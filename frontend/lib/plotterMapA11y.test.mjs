import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPlotter } from "./plotterPage.mjs";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// An element that only remembers its attributes, as strings.
const element = () => {
  const attributes = new Map();
  return {
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => attributes.set(name, String(value)),
  };
};

// One class of the Schedule Builder section list: a header row carrying the
// class colour, then a section row with its number and building.
const classRows = ([nbr, building]) => [
  { children: [{ style: { backgroundColor: "rgb(122, 0, 25)" } }, {}, {}] },
  {
    children: [
      {},
      {
        classList: { contains: () => false },
        firstElementChild: { textContent: String(nbr) },
      },
      {},
      {},
      { firstElementChild: { textContent: building } },
    ],
  },
];

// Builds the map on a stub Schedule Builder page whose schedule has the given
// sections, each meeting on Mondays only, in the order listed. `markup` is
// the HTML the map was built from, `press` clicks a day button, `pressed`
// reads aria-pressed off the seven day buttons and `label` is the canvas's
// accessible name.
const openMap = async (sections) => {
  const buildings = sections.map(([, building]) => building);
  const canvasContext = new Proxy(
    { canvas: {} },
    { get: (target, key) => (key in target ? target[key] : () => {}) }
  );
  const canvas = { ...element(), getContext: () => canvasContext };
  const dayButtons = Object.fromEntries(
    DAY_NAMES.map((day) => [`#gg-plotter-${day.toLowerCase()}-btn`, element()])
  );
  const elements = {
    ...dayButtons,
    "#rightside": { children: [], insertBefore: () => {} },
    "#gg-plotter-map": canvas,
    "#schedule-courses > div > div > table > tbody": {
      children: sections.flatMap(classRows),
    },
    "#app-header > div > div.row.app-crumbs.hidden-print > div > ol > li:nth-child(2) > a":
      { textContent: "Spring 2027" },
  };
  let markup;
  const context = loadPlotter({
    querySelector: (selector) => elements[selector] ?? {},
    htmlToElement: (html) => {
      if (html.includes('id="gg-plotter"')) markup = html;
      return { style: {} };
    },
    fetch: async (url) => ({
      json: async () =>
        new URL(url).searchParams
          .get("class_nbrs")
          .split(",")
          .map((id, i) => ({
            id: Number(id),
            meetings: [
              {
                sunday: false,
                monday: true,
                tuesday: false,
                wednesday: false,
                thursday: false,
                friday: false,
                saturday: false,
                start_time: i,
                end_time: i + 1,
                room: { building: buildings[i] },
              },
            ],
          })),
    }),
  });
  context.createUI();
  await context.updateMap();

  const buttons = Object.values(dayButtons);
  return {
    markup,
    press: (day) => buttons[DAYS.indexOf(day)].onclick(),
    pressed: () =>
      DAYS.filter(
        (day, i) => buttons[i].getAttribute("aria-pressed") === "true"
      ),
    released: () =>
      DAYS.filter(
        (day, i) => buttons[i].getAttribute("aria-pressed") === "false"
      ),
    label: () => canvas.getAttribute("aria-label"),
  };
};

const threeInOrder = [
  [401, "Walter Library"],
  [402, "Ford Hall"],
  [403, "Coffman Memorial Union"],
];

test("only the selected day's button is pressed", async () => {
  const map = await openMap(threeInOrder);
  assert.deepEqual(map.pressed(), ["Mon"]);
  assert.deepEqual(map.released(), ["Sun", "Tue", "Wed", "Thu", "Fri", "Sat"]);

  await map.press("Thu");
  assert.deepEqual(map.pressed(), ["Thu"]);
  assert.deepEqual(map.released(), ["Sun", "Mon", "Tue", "Wed", "Fri", "Sat"]);
});

test("every day button starts with a pressed state and the map as a named image", async () => {
  const { markup } = await openMap(threeInOrder);
  assert.equal(markup.match(/<button[^>]*aria-pressed="false"/g).length, 7);
  assert.match(
    markup,
    /<canvas id="gg-plotter-map" role="img" aria-label="Map of Monday"/
  );
});

test("the map names the day's stops in the order they are attended", async () => {
  const map = await openMap(threeInOrder);
  assert.equal(
    map.label(),
    "Map of Monday, 3 stops in order: Walter Library, Ford Hall, Coffman Memorial Union"
  );
});

test("a day with one class names its building", async () => {
  const map = await openMap([[401, "Walter Library"]]);
  assert.equal(map.label(), "Map of Monday: Walter Library");
});

test("the map says so when the day shown has no classes", async () => {
  const map = await openMap(threeInOrder);
  await map.press("Tue");
  assert.equal(map.label(), "Map of Tuesday: no classes");
});

test("a class without a building on the map is left out, as it is not drawn", async () => {
  const map = await openMap([
    [401, "Walter Library"],
    [402, "Online Only"],
  ]);
  assert.equal(map.label(), "Map of Monday: Walter Library");
});
