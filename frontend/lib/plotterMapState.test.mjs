import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPlotter } from "./plotterPage.mjs";

const meeting = {
  sunday: false,
  monday: true,
  tuesday: false,
  wednesday: false,
  thursday: false,
  friday: false,
  saturday: false,
};

// One class of the Schedule Builder section list: a header row carrying the
// class colour, then a section row with its number and building, marked the
// way Schedule Builder marks the row under the pointer.
const classRows = ([nbr, building], highlighted) => [
  {
    children: [
      { style: { backgroundColor: "rgb(122, 0, 25)" } },
      { textContent: `TEST ${nbr}: A class` },
      {},
    ],
  },
  {
    children: [
      {},
      {
        classList: { contains: (name) => highlighted && name === "info" },
        firstElementChild: { textContent: String(nbr) },
      },
      { textContent: "001 LEC" },
      {},
      { firstElementChild: { textContent: building } },
    ],
  },
];

// Runs the plotter content scripts on a stub Schedule Builder page. `show`
// switches to a schedule, optionally with one section's row highlighted, and
// reports what the map says; `network` delays or
// fails the next Schedule Builder API response, which otherwise has each
// section meet on Mondays in its building on the page. The page's week grid
// has the same classes in its Monday column. `pickDay` presses a
// day's button above the map. `leave` takes the map
// off the page, as leaving the schedule view does. `requests` are the
// queries of the API requests made, and `campus` the campus the page shows.
// `pictures.requested` are the pictures loaded, by address, and those whose
// address contains `pictures.broken` fail to load.
const openMap = (campus, brokenImage) => {
  const pictures = { requested: [], broken: brokenImage };
  const requests = [];
  const drawn = { circles: 0, text: [], images: [] };
  const canvasContext = new Proxy(
    { canvas: {} },
    {
      get: (target, key) => {
        if (key in target) return target[key];
        if (key === "arc") {
          return () => {
            drawn.circles += 1;
          };
        }
        if (key === "fillText") return (text) => drawn.text.push(text);
        if (key === "drawImage") return (image) => drawn.images.push(image.src);
        return () => {};
      },
    }
  );
  const sectionList = { children: [] };
  const distance = {};
  const report = {};
  const mapsLink = { style: {} };
  let canvasLabel;
  const canvas = {
    isConnected: true,
    getContext: () => canvasContext,
    setAttribute: (name, value) => {
      if (name === "aria-label") canvasLabel = value;
    },
  };
  const dayButtons = {};
  const dayButton = (selector) => {
    dayButtons[selector] ??= { setAttribute: () => {} };
    return dayButtons[selector];
  };
  // Monday's column of the week grid: a block for each class of the schedule
  const mondayColumn = {
    querySelectorAll: () =>
      sectionList.children
        .filter((row) => row.children.length === 3)
        .map((row) => ({
          title: `${row.children[1].textContent.split(":")[0]} 001 LEC`,
        })),
  };
  const elements = {
    'td.itin-day[data-day="1"]': mondayColumn,
    'td.itin-day[data-day="2"]': { querySelectorAll: () => [] },
    "#gg-plotter-map": canvas,
    "#rightside": { insertBefore: () => {}, children: [] },
    "#gg-plotter-distance": distance,
    "#gg-plotter-report": report,
    "#gg-plotter-gmaps": mapsLink,
    "#schedule-courses > div > div > table > tbody": sectionList,
    "#app-header > div > div.row.app-crumbs.hidden-print > div > ol > li:nth-child(2) > a":
      { textContent: "Spring 2027" },
  };
  let buildings = [];
  let nextResponse = Promise.resolve();
  const network = {
    hold: () => {
      let release;
      nextResponse = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
    fail: () => {
      nextResponse = Promise.reject(new Error("Failed to fetch"));
    },
  };
  const context = loadPlotter({
    campus,
    pictures,
    querySelector: (selector) =>
      elements[selector] ??
      (/^#gg-plotter-\w+-btn$/.test(selector) ? dayButton(selector) : {}),
    fetch: async (url) => {
      requests.push(new URL(url).search);
      const response = nextResponse;
      nextResponse = Promise.resolve();
      await response;
      return {
        json: async () =>
          new URL(url).searchParams
            .get("class_nbrs")
            .split(",")
            .map((id, i) => ({
              id: Number(id),
              meetings: [
                {
                  ...meeting,
                  start_time: i,
                  end_time: i + 1,
                  room: { building: buildings[i] },
                },
              ],
            })),
      };
    },
  });

  const read = () => ({
    warning: report.textContent,
    distance: distance.textContent,
    link: mapsLink.href,
    linkShown: mapsLink.style.visibility !== "hidden",
    circles: drawn.circles,
    text: drawn.text,
    images: drawn.images,
    label: canvasLabel,
  });
  const show = async (sections, highlighted) => {
    buildings = sections.map(([, building]) => building);
    sectionList.children = sections.flatMap((section) =>
      classRows(section, section[0] === highlighted)
    );
    drawn.circles = 0;
    drawn.text = [];
    drawn.images = [];
    await context.updateMap();
    return read();
  };
  const pickDay = async (day) => {
    drawn.circles = 0;
    await dayButton(`#gg-plotter-${day.toLowerCase()}-btn`).onclick();
    return read();
  };
  const leave = () => {
    canvas.isConnected = false;
  };
  context.createUI();
  return { show, pickDay, read, leave, network, requests, pictures };
};

const oneWithoutRoom = [
  [101, "Kenneth H Keller Hall"],
  [102, "Vincent Hall"],
  [103, "No room listed."],
];
const allWithRooms = [
  [201, "Walter Library"],
  [202, "Ford Hall"],
];
const threeInOrder = [
  [401, "Walter Library"],
  [402, "Ford Hall"],
  [403, "Coffman Memorial Union"],
];
const onlineOnly = [
  [301, "Online Only"],
  [302, "Online Only"],
];

test("one section without a location is reported in the singular", async () => {
  const { show } = openMap();
  const map = await show(oneWithoutRoom);
  assert.equal(map.warning, "Warning: 1 section does not have a location");
});

test("a day none of the classes meet on has no warning", async () => {
  const { show, pickDay } = openMap();
  await show(oneWithoutRoom);

  const tuesday = await pickDay("Tuesday");
  assert.equal(tuesday.warning, "");
  assert.equal(tuesday.circles, 0);

  const monday = await pickDay("Monday");
  assert.equal(monday.warning, "Warning: 1 section does not have a location");
  assert.equal(monday.circles, 2);
});

test("the warning goes away on a schedule where every class has a room", async () => {
  const { show } = openMap();
  await show(oneWithoutRoom);
  const map = await show(allWithRooms);
  assert.equal(map.warning, "");
  assert.equal(map.circles, 2);
});

test("a schedule of online classes drops the previous route, distance and link", async () => {
  const { show } = openMap();
  const previous = await show(allWithRooms);
  assert.equal(previous.circles, 2);
  assert.match(previous.distance, /^Distance: >0\.\d+ miles$/);

  const map = await show(onlineOnly);
  assert.equal(map.circles, 0);
  assert.deepEqual(map.text, ["No Classes"]);
  assert.equal(map.distance, "");
  assert.equal(map.link, "https://www.google.com/maps/dir/");
  assert.equal(map.warning, "Warning: 2 sections do not have a location");
});

test("a day with a single class shows no distance", async () => {
  const { show } = openMap();
  await show(allWithRooms);
  const map = await show([[201, "Walter Library"]]);
  assert.equal(map.circles, 1);
  assert.equal(map.distance, "");
});

test("a day with every class in one building shows no distance", async () => {
  const { show } = openMap();
  await show(allWithRooms);
  const map = await show([
    [501, "Walter Library"],
    [502, "Walter Library"],
  ]);
  assert.equal(map.circles, 2);
  assert.equal(map.distance, "");
  assert.equal(map.linkShown, true);
});

test("leaving a building and coming back to it still shows the walk", async () => {
  const { show } = openMap();
  const map = await show([
    [601, "Walter Library"],
    [602, "Ford Hall"],
    [603, "Walter Library"],
  ]);
  assert.match(map.distance, /^Distance: >0\.\d+ miles$/);
});

test("a day on both campuses shows the real distance between them", async () => {
  const { show } = openMap();
  const map = await show([
    [701, "Walter Library"],
    [702, "Green Hall"],
  ]);
  assert.equal(map.distance, "Distance: >2.64 miles");
});

test("a day with no classes does not offer Google Maps, a day with one does", async () => {
  const { show } = openMap();
  assert.equal((await show(allWithRooms)).linkShown, true);
  assert.equal((await show(onlineOnly)).linkShown, false);

  const oneClass = await show([[201, "Walter Library"]]);
  assert.equal(oneClass.linkShown, true);
  assert.match(
    oneClass.link,
    /^https:\/\/www\.google\.com\/maps\/dir\/-?[\d.]+,-?[\d.]+$/
  );
});

test("a late response for the previous schedule does not bring its route back", async () => {
  const { show, network } = openMap();
  const release = network.hold();
  const previous = show(allWithRooms);
  await show(onlineOnly);
  release();

  const map = await previous;
  assert.equal(map.circles, 0);
  assert.deepEqual(map.text, ["No Classes"]);
  assert.equal(map.distance, "");
  assert.equal(map.link, "https://www.google.com/maps/dir/");
  assert.equal(map.warning, "Warning: 2 sections do not have a location");
});

test("a response that arrives after the schedule view is left draws nothing", async () => {
  const { show, leave, network } = openMap();
  const release = network.hold();
  const update = show(allWithRooms);
  leave();
  release();

  const map = await update;
  assert.equal(map.circles, 0);
  assert.deepEqual(map.text, []);
  assert.equal(map.distance, undefined);
  assert.equal(map.link, undefined);
});

test("a failed sections request leaves nothing of the previous schedule", async () => {
  const { show, network } = openMap();
  await show(oneWithoutRoom);
  network.fail();

  const map = await show(allWithRooms);
  assert.equal(map.warning, "");
  assert.equal(map.circles, 0);
  assert.deepEqual(map.text, ["No Classes"]);
  assert.equal(map.distance, "");
  assert.equal(map.link, "https://www.google.com/maps/dir/");
});

test("a failed sections request still warns, on the days the class is in the week grid", async () => {
  const { show, pickDay, network } = openMap();
  network.fail();

  const monday = await show(oneWithoutRoom);
  assert.equal(monday.warning, "Warning: 1 section does not have a location");
  assert.equal(monday.circles, 0);

  network.fail();
  const tuesday = await pickDay("Tuesday");
  assert.equal(tuesday.warning, "");
});

test("the Google Maps link runs first class to last, also with a row highlighted", async () => {
  const { show } = openMap();
  const stop = async (section) => (await show([section])).link.split("/").pop();
  const [walter, ford, coffman] = threeInOrder;
  const stops = [await stop(walter), await stop(ford), await stop(coffman)];
  const firstToLast = `https://www.google.com/maps/dir/${stops.join("/")}`;

  assert.equal((await show(threeInOrder)).link, firstToLast);
  assert.equal((await show(threeInOrder, 402)).link, firstToLast);
});

test("the map asks Schedule Builder for sections of the page's campus", async () => {
  const duluth = openMap({ campus: "UMNDL", institution: "UMNDL" });
  await duluth.show([[46030, "Bohannon Hall"]]);
  const rochester = openMap({ campus: "UMNRO", institution: "UMNTC" });
  await rochester.show([[46031, "University Square"]]);

  assert.deepEqual(duluth.requests, [
    "?type=sections&institution=UMNDL&campus=UMNDL&term=1273&class_nbrs=46030",
  ]);
  assert.deepEqual(rochester.requests, [
    "?type=sections&institution=UMNTC&campus=UMNRO&term=1273&class_nbrs=46031",
  ]);
});

test("the map names the day's stops in the order they are attended", async () => {
  const { show } = openMap();
  const map = await show(threeInOrder);
  assert.equal(
    map.label,
    "Map of Monday, 3 stops in order: Walter Library, Ford Hall, Coffman Memorial Union"
  );
});

test("a day with one class on the map names its building", async () => {
  const { show } = openMap();
  const map = await show([
    [201, "Walter Library"],
    [301, "Online Only"],
  ]);
  assert.equal(map.label, "Map of Monday: Walter Library");
});

test("a map with nothing drawn does not claim the day has no classes", async () => {
  const { show, network } = openMap();
  await show(allWithRooms);
  const online = await show(onlineOnly);
  assert.equal(online.label, "Map of Monday: no stops");

  network.fail();
  const failed = await show(threeInOrder);
  assert.equal(failed.label, "Map of Monday: no stops");
});

const MAP_PICTURE = "plotter/walking.webp";
const LOGO = "static/icons/icon-128.png";

test("the map picture and logo are loaded when the map is first drawn, once", async () => {
  const { show, pictures } = openMap();
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
  assert.deepEqual(pictures.requested, []);

  const map = await show(allWithRooms);
  assert.deepEqual(pictures.requested, [MAP_PICTURE, LOGO]);
  assert.deepEqual(map.images, [MAP_PICTURE, LOGO]);

  const again = await show(threeInOrder);
  assert.deepEqual(pictures.requested, [MAP_PICTURE, LOGO]);
  assert.deepEqual(again.images, [MAP_PICTURE, LOGO]);
});

test("a map picture that cannot load leaves the route and the logo, and is tried again", async () => {
  const { show, pictures } = openMap(undefined, MAP_PICTURE);
  const map = await show(allWithRooms);
  assert.deepEqual(map.images, [LOGO]);
  assert.equal(map.circles, 2);
  assert.match(map.distance, /^Distance: >0\.\d+ miles$/);

  // the next draw asks for the missing picture alone
  pictures.broken = undefined;
  const retried = await show(allWithRooms);
  assert.deepEqual(pictures.requested, [MAP_PICTURE, LOGO, MAP_PICTURE]);
  assert.deepEqual(retried.images, [MAP_PICTURE, LOGO]);
});
