import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const source = readExtensionScript("plotter/main.js");

const days = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

// main.js is a plain content script, so load it the way the browser does,
// with only the parts of the page that the day buttons touch.
const loadPlotter = () => {
  let buttons = {};
  let markup;
  const context = vm.createContext({
    chrome: {
      storage: {
        sync: {
          // the map is not under test here
          get: async () => ({ settings: { "sb:showMapOfClasses": false } }),
        },
        onChanged: { addListener: () => {} },
      },
      runtime: { getURL: (path) => path },
    },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
    htmlToElement: (html) => {
      markup = html;
      return { style: {} };
    },
    debug: () => {},
    document: {
      body: { appendChild: () => {} },
      querySelector: (selector) =>
        selector === "#rightside"
          ? { children: [], insertBefore: () => {} }
          : buttons[selector],
    },
  });
  vm.runInContext(source, context);

  // Schedule Builder replaces the whole view on a Calendar/Agenda switch,
  // so every createUI() call starts from freshly built buttons.
  const createUI = () => {
    buttons = Object.fromEntries(
      days.map((day) => [
        `#gg-plotter-${day}-btn`,
        {
          className: "btn btn-default",
          setAttribute(name, value) {
            this[name] = String(value);
          },
        },
      ])
    );
    vm.runInContext("createUI()", context);
    return buttons;
  };
  const activeDays = () =>
    days.filter((day) =>
      buttons[`#gg-plotter-${day}-btn`].className.includes("active")
    );
  const ariaPressed = () =>
    days.map((day) => buttons[`#gg-plotter-${day}-btn`]["aria-pressed"]);
  // declared with let, so it is not a property of the context
  const daySelected = () => vm.runInContext("daySelected", context);

  return {
    createUI,
    activeDays,
    ariaPressed,
    daySelected,
    markup: () => markup,
  };
};

test("the map opens with Monday highlighted", () => {
  const plotter = loadPlotter();
  plotter.createUI();

  assert.deepEqual(plotter.activeDays(), ["monday"]);
});

test("the highlighted day is still the drawn day after a view switch", async () => {
  const plotter = loadPlotter();
  const buttons = plotter.createUI();
  await buttons["#gg-plotter-wednesday-btn"].onclick();
  assert.deepEqual(plotter.activeDays(), ["wednesday"]);

  plotter.createUI();

  assert.equal(plotter.daySelected(), "Wednesday");
  assert.deepEqual(plotter.activeDays(), ["wednesday"]);
});

test("only the highlighted day's button is pressed for screen readers", async () => {
  const plotter = loadPlotter();
  const buttons = plotter.createUI();
  assert.deepEqual(plotter.ariaPressed(), [
    "false",
    "true",
    "false",
    "false",
    "false",
    "false",
    "false",
  ]);

  await buttons["#gg-plotter-wednesday-btn"].onclick();
  assert.deepEqual(plotter.ariaPressed(), [
    "false",
    "false",
    "false",
    "true",
    "false",
    "false",
    "false",
  ]);
});

test("the map is built as an image named after the day it draws", async () => {
  const plotter = loadPlotter();
  const buttons = plotter.createUI();
  assert.equal(
    plotter.markup().match(/<button[^>]*aria-pressed="false"/g).length,
    7
  );
  assert.match(
    plotter.markup(),
    /<canvas id="gg-plotter-map" role="img" aria-label="Map of Monday"/
  );

  await buttons["#gg-plotter-wednesday-btn"].onclick();
  plotter.createUI();
  assert.match(plotter.markup(), /role="img" aria-label="Map of Wednesday"/);
});
