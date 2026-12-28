import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const calendarScript = readExtensionScript("calendar/calendar.js");
const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// Runs a content script on a stub page with the given stored settings and
// elements, counting what each DOM change costs. The settings read answers
// once `storageAnswers` resolves.
const runContentScript = async (
  script,
  { settings, elements = {}, storageAnswers }
) => {
  const page = {
    storageReads: 0,
    logs: 0,
    queries: [],
    observers: [],
    timers: [],
  };
  let settingsChanged;
  const template = {
    content: {
      firstChild: {
        childNodes: [],
        querySelector: () => ({}),
        querySelectorAll: () => [],
        attachShadow: () => ({ append: () => {} }),
      },
    },
  };

  vm.runInNewContext(script, {
    window: { addEventListener: () => {} },
    console: {
      log: () => {
        page.logs += 1;
      },
    },
    setTimeout: (callback, delay) => page.timers.push({ callback, delay }),
    clearTimeout: () => {},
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
    document: {
      body: {},
      documentElement: { dataset: { ggCampus: "UMNTC" } },
      createElement: () => template,
      getElementsByClassName: (name) =>
        name === "row"
          ? [null, null, null, null, elements.buttonRow]
          : [elements.buttons],
      querySelector: (selector) => {
        page.queries.push(selector);
        return elements[selector];
      },
      querySelectorAll: (selector) => elements[selector] ?? [],
    },
    MutationObserver: function MutationObserver(callback) {
      this.observe = () => page.observers.push(callback);
    },
  });
  await settled();

  page.changeDom = async (times = 1) => {
    for (let i = 0; i < times; i++) {
      page.observers.forEach((callback) => callback([]));
    }
    await settled();
  };
  page.changeSettings = (newValue) =>
    settingsChanged({ settings: { newValue } }, "sync");
  return page;
};

const BUTTONS = "div[class='myu_btn-group col-lg-12']";

// A MyU page whose schedule button row has three children, like the Academics
// tab; `inserted` collects what the script adds after the buttons.
const schedulePage = () => {
  const inserted = [];
  const buttonRow = {
    children: [{}, {}, {}],
    insertBefore: (element) => {
      inserted.push(element);
      buttonRow.children.push(element);
    },
  };
  const buttons = { parentNode: buttonRow, nextSibling: null };
  return { inserted, elements: { [BUTTONS]: buttons, buttonRow, buttons } };
};

test("MyU: the setting is read once, however often the page changes", async () => {
  const page = await runContentScript(calendarScript, {
    settings: { "myu:addToCalendarButton": true },
  });
  const logsAfterLoad = page.logs;

  await page.changeDom(300);

  assert.equal(page.storageReads, 1);
  assert.equal(page.logs, logsAfterLoad);
});

test("MyU: the calendar button is added once to the schedule buttons", async () => {
  const { inserted, elements } = schedulePage();
  const page = await runContentScript(calendarScript, {
    settings: { "myu:addToCalendarButton": true },
    elements,
  });

  await page.changeDom(300);

  assert.equal(inserted.length, 1);
});

test("MyU: the calendar button follows the setting", async () => {
  const { inserted, elements } = schedulePage();
  const page = await runContentScript(calendarScript, {
    settings: { "myu:addToCalendarButton": false },
    elements,
  });

  await page.changeDom();
  assert.equal(inserted.length, 0);

  page.changeSettings({ "myu:addToCalendarButton": true });
  assert.equal(inserted.length, 1);
  assert.equal(page.storageReads, 1);
});

test("MyU: turning the setting off removes the calendar button at once", async () => {
  const { elements } = schedulePage();
  let removed = false;
  elements["#gg_gcal_btn_group"] = {
    remove: () => {
      removed = true;
    },
  };
  const page = await runContentScript(calendarScript, {
    settings: { "myu:addToCalendarButton": true },
    elements,
  });
  assert.equal(removed, false);

  page.changeSettings({ "myu:addToCalendarButton": false });

  assert.equal(removed, true);
});

test("Schedule Builder: the setting is read once, however often the page changes", async () => {
  const page = await runContentScript(sidebarScript, {
    settings: { "sb:displayGraphsInline": true },
    elements: { "#app-container": {} },
  });

  await page.changeDom(300);

  assert.equal(page.storageReads, 1);
});

test("Schedule Builder: graphs follow the setting", async () => {
  const page = await runContentScript(sidebarScript, {
    settings: { "sb:displayGraphsInline": false },
    elements: { "#app-container": {} },
  });

  await page.changeDom();
  assert.ok(!page.queries.includes(".course-list-results"));

  page.changeSettings({ "sb:displayGraphsInline": true });
  await page.changeDom();
  assert.ok(page.queries.includes(".course-list-results"));
  assert.equal(page.storageReads, 1);
});

// The popup shows a setting that was never stored as on, so every reader
// has to treat it as on too.
test("Schedule Builder: graphs show when the setting was never stored", async () => {
  const page = await runContentScript(sidebarScript, {
    settings: undefined,
    elements: { "#app-container": {} },
  });

  await page.changeDom();

  assert.ok(page.queries.includes(".course-list-results"));
});

test("Schedule Builder: graphs stay on when only another setting has been stored", async () => {
  const page = await runContentScript(sidebarScript, {
    settings: { "myu:addToCalendarButton": false },
    elements: { "#app-container": {} },
  });

  await page.changeDom();

  assert.ok(page.queries.includes(".course-list-results"));
});

test("MyU: the calendar button is added when the setting was never stored", async () => {
  const { inserted, elements } = schedulePage();
  const page = await runContentScript(calendarScript, {
    settings: undefined,
    elements,
  });

  await page.changeDom();

  assert.equal(inserted.length, 1);
});

test("Schedule Builder: turning the setting off removes the graphs at once", async () => {
  const removed = [];
  const graph = (name) => ({ remove: () => removed.push(name) });
  const page = await runContentScript(sidebarScript, {
    settings: { "sb:displayGraphsInline": true },
    elements: {
      "#app-container": {},
      ".gopher-grades-container, .gopher-grades-portal": [
        graph("search result"),
        graph("scheduled course"),
      ],
    },
  });
  assert.deepEqual(removed, []);

  page.changeSettings({ "sb:displayGraphsInline": false });

  assert.deepEqual(removed, ["search result", "scheduled course"]);
});

test("Schedule Builder: graphs turned off stay off when the delayed second look runs", async () => {
  let graphsAdded = 0;
  const panelBody = {
    querySelector: () => undefined,
    prepend: () => {
      graphsAdded += 1;
    },
  };
  const parts = {
    "a[name]": { getAttribute: () => "CSCI1133" },
    ".panel-heading": { innerText: "CSCI 1133: Introduction to Computing" },
    ".panel-body": panelBody,
  };
  const course = { querySelector: (selector) => parts[selector] };
  const page = await runContentScript(sidebarScript, {
    settings: { "sb:displayGraphsInline": true },
    elements: {
      ".course-list-results": {
        querySelectorAll: () => [{ parentElement: course }],
      },
    },
  });
  assert.equal(graphsAdded, 1);

  page.changeSettings({ "sb:displayGraphsInline": false });
  // the debounce window closes, then the second look scheduled at load runs
  page.timers
    .sort((a, b) => a.delay - b.delay)
    .forEach(({ callback }) => callback());

  assert.equal(graphsAdded, 1);
});

test("a change made while the first read is pending is not overwritten by it", async () => {
  let answer;
  const storageAnswers = new Promise((resolve) => {
    answer = resolve;
  });
  const { inserted, elements } = schedulePage();
  const page = await runContentScript(calendarScript, {
    settings: { "myu:addToCalendarButton": true },
    elements,
    storageAnswers,
  });

  page.changeSettings({ "myu:addToCalendarButton": false });
  answer();
  await page.changeDom();

  assert.equal(inserted.length, 0);
});
