import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";
import { loadPlotter, twinCities } from "./plotterPage.mjs";

const SPRING_2027 = 1273;

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// The Schedule Builder API on a network where a request waits for `answer` or
// `fail`. `requests` are the section numbers each request made asks for, and
// `UNKNOWN` is one the API does not know.
const UNKNOWN = 999;
const openApi = () => {
  const requests = [];
  let waiting = [];
  const context = loadPlotter({
    fetch: (url) =>
      new Promise((resolve, reject) => {
        const nbrs = new URL(url).searchParams.get("class_nbrs");
        requests.push(nbrs);
        const sections = nbrs
          .split(",")
          .map(Number)
          .map((id) =>
            id === UNKNOWN ? { valid: false } : { id, meetings: [] }
          );
        waiting.push({
          answer: () => resolve({ json: async () => sections }),
          answerBadly: () => resolve({ json: async () => ({ error: "busy" }) }),
          fail: () => reject(new Error("Failed to fetch")),
        });
      }),
  });
  const api = vm.runInContext("SBAPI", context);
  const settle = (how) => {
    waiting.forEach((request) => request[how]());
    waiting = [];
  };
  return {
    requests,
    load: async (...nbrs) => {
      const sections = await api.fetchSectionInformation(
        nbrs,
        SPRING_2027,
        twinCities
      );
      return Array.from(sections, ({ id }) => id);
    },
    answer: () => settle("answer"),
    answerBadly: () => settle("answerBadly"),
    fail: () => settle("fail"),
  };
};

test("map updates that overlap share one request for a schedule's sections", async () => {
  const { load, answer, requests } = openApi();
  const updates = [load(101, 102), load(101, 102), load(101, 102)];
  answer();

  assert.deepEqual(await Promise.all(updates), [
    [101, 102],
    [101, 102],
    [101, 102],
  ]);
  assert.deepEqual(await load(101, 102), [101, 102]);
  assert.deepEqual(requests, ["101,102"]);
});

test("a map update that starts as the response arrives does not ask again", async () => {
  const { load, answer, requests } = openApi();
  let done = false;
  const updates = [
    load(101).finally(() => {
      done = true;
    }),
  ];
  answer();
  const updateUntilDone = async () => {
    if (done) return;
    updates.push(load(101));
    await null;
    await updateUntilDone();
  };
  await updateUntilDone();
  answer();

  await Promise.all(updates);
  assert.deepEqual(requests, ["101"]);
});

test("another schedule does not wait for the previous one's request", async () => {
  const { load, answer, requests } = openApi();
  const updates = [load(101, 102), load(101, 103)];
  answer();

  assert.deepEqual(await Promise.all(updates), [
    [101, 102],
    [101, 103],
  ]);
  assert.deepEqual(requests, ["101,102", "101,103"]);
});

test("sections whose shared request failed are asked for again", async () => {
  const { load, answer, fail, requests } = openApi();
  const updates = [load(101), load(101)];
  fail();
  const results = await Promise.allSettled(updates);
  assert.deepEqual(
    results.map(({ status }) => status),
    ["rejected", "rejected"]
  );

  const retry = load(101);
  answer();
  assert.deepEqual(await retry, [101]);
  assert.deepEqual(requests, ["101", "101"]);
});

test("a section the API does not know is asked for once", async () => {
  const { load, answer, requests } = openApi();
  const update = load(101, UNKNOWN);
  answer();
  assert.deepEqual(await update, [101]);

  const redraw = load(101, UNKNOWN);
  answer();
  assert.deepEqual(await redraw, [101]);
  assert.deepEqual(requests, ["101,999"]);
});

test("a response that is not a section list does not count as an answer", async () => {
  const { load, answer, answerBadly, requests } = openApi();
  const update = load(101);
  answerBadly();
  await assert.rejects(update);

  const retry = load(101);
  answer();
  assert.deepEqual(await retry, [101]);
  assert.deepEqual(requests, ["101", "101"]);
});

// A page element with the parts of the DOM the script looks at: its ancestors
// and the selectors that find it.
const element = (parent, ...selectors) => {
  const node = {
    parent,
    style: {},
    children: [],
    classList: { toggle: () => {} },
    isConnected: true,
    getContext: () => ({}),
    setAttribute: () => {},
    insertBefore: () => {},
    contains: (other) =>
      other === node || Boolean(other?.parent && node.contains(other.parent)),
    is: (selector) => selectors.includes(selector),
    matches: (list) => list.split(", ").some(node.is),
  };
  return node;
};

// Runs the map content script on a stub Schedule Builder page showing a built
// schedule. `change` reports one page change to the script and says how many
// times the map was updated for it; while `network.down`, loading the sections
// fails. The script reads the time from `clock`.
const openSchedule = async () => {
  const html = element(null, "html");
  const main = element(html);
  const crumbs = element(html, ".app-crumbs");
  const sectionList = element(main, "#schedule-courses");
  const cell = element(sectionList, "#schedule-courses td");
  const rightside = element(main, "#rightside");
  const plotter = element(rightside, "#gg-plotter");
  const elements = {
    html,
    main,
    crumbs,
    term: element(crumbs),
    header: element(html),
    sectionList,
    cell,
    preferred: element(cell),
    unscheduled: element(main),
    rightside,
    calendar: element(rightside, "#schedule-main"),
    plotter,
    canvas: element(plotter, "#gg-plotter-map"),
    mapButton: element(rightside, "#gg-map-btn-btn", "#gg-map-btn"),
  };
  const all = Object.values(elements);
  const network = { down: false };
  const clock = { now: 0 };
  let updates = 0;
  let pageChanged;
  const context = vm.createContext({
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: { get: async () => ({ settings: undefined }) },
        onChanged: { addListener: () => {} },
      },
    },
    // main.js takes these from sidebar/sidebar.js and the plotter scripts
    htmlToElement: () => plotter,
    log: () => {},
    Date: { now: () => clock.now },
    getTermStrm: () => SPRING_2027,
    getCampus: () => twinCities,
    SBAPI: {
      fetchSectionInformation: async () => {
        updates += 1;
        if (network.down) throw new Error("Failed to fetch");
        return [];
      },
    },
    Image: function Image() {
      this.decode = async () => {};
    },
    Mapper: function Mapper() {
      this.drawMap = () => {};
    },
    calculateDistances: () => 0,
    pixelsToLatLong: () => [],
    document: {
      body: { appendChild: () => {} },
      querySelector: (selector) =>
        all.find((node) => node.is(selector)) ?? element(plotter),
      querySelectorAll: (list) => all.filter((node) => node.matches(list)),
    },
    MutationObserver: function MutationObserver(callback) {
      pageChanged = callback;
      this.observe = () => {};
    },
  });
  vm.runInContext(readExtensionScript("plotter/main.js"), context);
  await settled();

  // what the section list says does not matter here
  context.getScheduleSections = () => ({ sections: [] });
  const updatesDuring = async (action) => {
    updates = 0;
    await action();
    return updates;
  };
  return {
    network,
    clock,
    pressMap: () => updatesDuring(() => context.toggleMap()),
    change: (type, name) =>
      updatesDuring(() => pageChanged([{ type, target: elements[name] }])),
  };
};

test("opening the map draws it once, closing it does not", async () => {
  const { pressMap, change } = await openSchedule();
  assert.equal(await pressMap(), 1);
  assert.equal(await change("attributes", "mapButton"), 0);
  assert.equal(await pressMap(), 0);
  assert.equal(await change("childList", "sectionList"), 0);
});

test("the map is redrawn when what it draws changes", async () => {
  const { pressMap, change } = await openSchedule();
  await pressMap();
  // the next schedule, a view switch, the row highlight, the term, the campus
  assert.equal(await change("childList", "sectionList"), 1);
  assert.equal(await change("childList", "cell"), 1);
  assert.equal(await change("childList", "main"), 1);
  assert.equal(await change("childList", "rightside"), 1);
  assert.equal(await change("attributes", "cell"), 1);
  assert.equal(await change("childList", "term"), 1);
  assert.equal(await change("attributes", "html"), 1);
});

test("the map is not redrawn for the rest of the page", async () => {
  const { pressMap, change } = await openSchedule();
  await pressMap();
  // scrolling, a Preferred dropdown, the unscheduled list, the calendar
  assert.equal(await change("attributes", "header"), 0);
  assert.equal(await change("attributes", "preferred"), 0);
  assert.equal(await change("childList", "unscheduled"), 0);
  assert.equal(await change("childList", "calendar"), 0);
  assert.equal(await change("attributes", "calendar"), 0);
  assert.equal(await change("childList", "plotter"), 0);
});

test("after a failed load any page change tries again, once per cool-down", async () => {
  const { pressMap, change, network, clock } = await openSchedule();
  await pressMap();

  network.down = true;
  assert.equal(await change("childList", "sectionList"), 1);
  assert.equal(await change("attributes", "header"), 0);
  // nor does the row highlight, with nothing on the map to highlight
  assert.equal(await change("attributes", "cell"), 0);
  clock.now += 5000;
  assert.equal(await change("attributes", "header"), 1);
  assert.equal(await change("attributes", "header"), 0);
  // a new schedule does not wait
  assert.equal(await change("childList", "sectionList"), 1);

  network.down = false;
  clock.now += 5000;
  assert.equal(await change("attributes", "header"), 1);
  clock.now += 5000;
  assert.equal(await change("attributes", "header"), 0);
  assert.equal(await change("attributes", "cell"), 1);
});
