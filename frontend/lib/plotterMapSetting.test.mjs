import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const source = readExtensionScript("plotter/main.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const MAP_SETTING = "sb:showMapOfClasses";

// Runs the map content script on a stub Schedule Builder page that is showing
// a built schedule, with the given stored settings; the settings read answers
// once `storageAnswers` resolves; `campus` is the campus the plan is for.
// `shown` says what the script has on the
// page: Schedule Builder has two button bars, so a shown map has two buttons.
const openSchedule = async ({ settings, storageAnswers, campus = "UMNTC" }) => {
  let currentCampus = campus;
  const page = { storageReads: 0 };
  const root = {};
  const added = [];
  let pageChanged;
  let settingsChanged;

  const node = (html) => {
    const element = {
      html,
      style: {},
      contains: () => false,
      remove: () => added.splice(added.indexOf(element), 1),
    };
    return element;
  };
  const withId = (id) =>
    added.filter(({ html }) => html.includes(`id="${id}"`));
  // one in each of the page's two button bars
  const mapButtons = () => [
    ...withId("gg-map-btn"),
    ...withId("gg-map-btn-narrow"),
  ];
  const schedule = {};
  const container = {
    children: [],
    insertBefore: (element) => added.push(element),
  };

  vm.runInNewContext(source, {
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: {
          get: async () => {
            page.storageReads += 1;
            await storageAnswers;
            return { settings };
          },
        },
        onChanged: {
          addListener: (listener) => {
            settingsChanged = listener;
          },
        },
      },
    },
    // main.js takes these from sidebar/sidebar.js and plotter/util.js
    htmlToElement: (html) => node(html.trim()),
    getCampus: () => ({ campus: currentCampus }),
    log: () => {},
    debug: () => {},
    document: {
      documentElement: root,
      querySelector: (selector) => {
        if (selector === "#schedule-main") return schedule;
        if (selector === "#gg-map-btn" || selector === "#gg-map-btn-narrow") {
          return withId(selector.slice(1))[0];
        }
        if (selector === "#gg-plotter") return withId("gg-plotter")[0];
        // the day buttons inside the map
        if (/^#gg-plotter-\w+-btn$/.test(selector)) {
          return { setAttribute: () => {} };
        }
        return container;
      },
      querySelectorAll: (selector) =>
        selector === "#gg-plotter, #gg-map-btn, #gg-map-btn-narrow"
          ? [...withId("gg-plotter"), ...mapButtons()]
          : [],
    },
    MutationObserver: function MutationObserver(callback) {
      pageChanged = callback;
      this.observe = () => {};
    },
  });
  await settled();

  page.shown = () => ({
    maps: withId("gg-plotter").length,
    mapButtons: mapButtons().length,
  });
  page.changeDom = async () => {
    await pageChanged([{ type: "childList", target: {} }]);
  };
  // Schedule Builder changes campus in place, and the extension then rewrites
  // the campus on the root element
  page.changeCampus = async (newCampus) => {
    currentCampus = newCampus;
    await pageChanged([
      { type: "attributes", target: root, attributeName: "data-gg-campus" },
    ]);
  };
  page.changeSettings = (newValue) =>
    settingsChanged({ settings: { newValue } }, "sync");
  return page;
};

const SHOWN = { maps: 1, mapButtons: 2 };
const HIDDEN = { maps: 0, mapButtons: 0 };

test("the map appears as soon as its setting is turned on", async () => {
  const page = await openSchedule({ settings: { [MAP_SETTING]: false } });
  await page.changeDom();
  assert.deepEqual(page.shown(), HIDDEN);

  page.changeSettings({ [MAP_SETTING]: true });

  assert.deepEqual(page.shown(), SHOWN);
  assert.equal(page.storageReads, 1);
});

test("the map goes away as soon as its setting is turned off", async () => {
  const page = await openSchedule({ settings: { [MAP_SETTING]: true } });
  assert.deepEqual(page.shown(), SHOWN);

  page.changeSettings({ [MAP_SETTING]: false });
  assert.deepEqual(page.shown(), HIDDEN);

  await page.changeDom();
  assert.deepEqual(page.shown(), HIDDEN);
});

test("the map can be turned off and on again without a reload", async () => {
  const page = await openSchedule({ settings: { [MAP_SETTING]: true } });

  page.changeSettings({ [MAP_SETTING]: false });
  page.changeSettings({ [MAP_SETTING]: true });
  await page.changeDom();

  assert.deepEqual(page.shown(), SHOWN);
});

test("a map setting changed while the first read is pending is not overwritten by it", async () => {
  let answer;
  const storageAnswers = new Promise((resolve) => {
    answer = resolve;
  });
  const page = await openSchedule({
    settings: { [MAP_SETTING]: true },
    storageAnswers,
  });

  page.changeSettings({ [MAP_SETTING]: false });
  answer();
  await page.changeDom();

  assert.deepEqual(page.shown(), HIDDEN);
});

// The popup shows a setting that was never stored as on, so the map is on too.
test("a schedule opened before any setting was stored shows the map", async () => {
  const page = await openSchedule({ settings: undefined });
  await page.changeDom();

  assert.deepEqual(page.shown(), SHOWN);
});

test("the map stays on when only another setting has been stored", async () => {
  const page = await openSchedule({
    settings: { "myu:addToCalendarButton": false },
  });
  await page.changeDom();

  assert.deepEqual(page.shown(), SHOWN);
});

test("clearing the stored settings turns the map back on", async () => {
  const page = await openSchedule({ settings: { [MAP_SETTING]: false } });

  page.changeSettings(undefined);

  assert.deepEqual(page.shown(), SHOWN);
});

// The map is a picture of the Twin Cities campus only.
test("a Duluth schedule has no map", async () => {
  const page = await openSchedule({
    settings: { [MAP_SETTING]: true },
    campus: "UMNDL",
  });
  await page.changeDom();

  assert.deepEqual(page.shown(), HIDDEN);
});

test("turning the map setting on does not show a map on a Duluth schedule", async () => {
  const page = await openSchedule({
    settings: { [MAP_SETTING]: false },
    campus: "UMNDL",
  });

  page.changeSettings({ [MAP_SETTING]: true });

  assert.deepEqual(page.shown(), HIDDEN);
});

test("the map follows the campus when it changes without a reload", async () => {
  const page = await openSchedule({ settings: { [MAP_SETTING]: true } });
  assert.deepEqual(page.shown(), SHOWN);

  await page.changeCampus("UMNDL");
  assert.deepEqual(page.shown(), HIDDEN);

  await page.changeCampus("UMNTC");
  assert.deepEqual(page.shown(), SHOWN);
});
