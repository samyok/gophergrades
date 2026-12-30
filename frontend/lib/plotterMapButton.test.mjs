import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const source = readExtensionScript("plotter/main.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// An element that keeps `className` and `classList` in step, as a page does,
// and stores attribute values as strings.
const element = (className = "") => {
  const classes = new Set(className.split(/\s+/).filter(Boolean));
  const attributes = new Map();
  return {
    style: {},
    children: [],
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => attributes.set(name, String(value)),
    get className() {
      return [...classes].join(" ");
    },
    set className(value) {
      classes.clear();
      value
        .split(/\s+/)
        .filter(Boolean)
        .forEach((name) => classes.add(name));
    },
    classList: {
      contains: (name) => classes.has(name),
      toggle: (name, force) =>
        force ? classes.add(name) : classes.delete(name),
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
  };
};

// One of Schedule Builder's two button bars (Schedule, Agenda, Print), which
// the script adds its Map button to as the third entry.
const buttonBar = () => {
  const bar = element("btn-group");
  bar.children = [element(), element(), element()];
  bar.insertBefore = (node, before) =>
    bar.children.splice(bar.children.indexOf(before), 0, node);
  return bar;
};

// The Map button as the script's template builds it: a wrapper around the
// button that is pressed.
const mapButton = (html) => {
  const wrapper = element();
  [, wrapper.id] = /<div id="([^"]*)"/.exec(html);
  const pressed = /<button[^>]*class="[^"]*\bactive\b/.test(html);
  const button = element(`btn btn-default${pressed ? " active" : ""}`);
  [, button.id] = /<button id="([^"]*)"/.exec(html);
  const ariaPressed = /<button[^>]*aria-pressed="([^"]*)"/.exec(html);
  if (ariaPressed) button.setAttribute("aria-pressed", ariaPressed[1]);
  wrapper.children = [button];
  wrapper.isMapButton = true;
  return wrapper;
};

// Runs the map content script on a stub Schedule Builder page showing a built
// schedule. The page has a button bar for wide windows and another for narrow
// ones, and only shows the one that fits.
const openSchedule = async () => {
  const wide = buttonBar();
  const narrow = buttonBar();
  const map = element();
  map.contains = () => false;
  const schedule = {};
  let pageChanged;
  const rightside = { children: [], insertBefore: () => {} };
  const mapButtons = () =>
    [wide, narrow].flatMap((bar) =>
      bar.children.filter((child) => child.isMapButton)
    );

  vm.runInNewContext(source, {
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: {
          get: async () => ({ settings: { "sb:showMapOfClasses": true } }),
        },
        onChanged: { addListener: () => {} },
      },
    },
    // main.js takes these from sidebar/sidebar.js and plotter/util.js
    htmlToElement: (html) =>
      html.includes('id="gg-map-btn') ? mapButton(html) : map,
    getCampus: () => ({ campus: "UMNTC" }),
    log: () => {},
    debug: () => {},
    document: {
      querySelector: (selector) => {
        if (selector === "#schedule-main") return schedule;
        if (selector === "#rightside") return rightside;
        if (selector === "#gg-plotter") return map;
        if (selector === "#gg-map-btn" || selector === "#gg-map-btn-narrow") {
          return mapButtons().find(({ id }) => `#${id}` === selector) ?? null;
        }
        if (selector === "div#rightside div.btn-group") return wide;
        if (selector.startsWith("#button-bar >")) return narrow;
        // nothing to draw on: these tests are about the buttons
        if (selector === "#gg-plotter-map") return null;
        // the day buttons inside the map
        return element();
      },
      querySelectorAll: (selector) =>
        selector === "#gg-map-btn-btn, #gg-map-btn-narrow-btn"
          ? mapButtons().map((wrapper) => wrapper.children[0])
          : [],
    },
    MutationObserver: function MutationObserver(callback) {
      pageChanged = callback;
      this.observe = () => {};
    },
  });
  await settled();

  const [wideButton, narrowButton] = mapButtons().map(
    (wrapper) => wrapper.children[0]
  );
  return {
    ids: () =>
      mapButtons().flatMap((wrapper) => [wrapper.id, wrapper.children[0].id]),
    wideButton,
    narrowButton,
    // Schedule Builder draws one of its bars again, without the Map button
    redraw: async (bar) => {
      const drawn = { wide, narrow }[bar];
      drawn.children = drawn.children.filter((child) => !child.isMapButton);
      await pageChanged([{ type: "childList", target: {} }]);
    },
    mapShown: () => map.style.display === "block",
    pressed: () => ({
      wide: wideButton.classList.contains("active"),
      narrow: narrowButton.classList.contains("active"),
    }),
    ariaPressed: () => ({
      wide: wideButton.getAttribute("aria-pressed"),
      narrow: narrowButton.getAttribute("aria-pressed"),
    }),
  };
};

const BOTH_BUTTONS = [
  "gg-map-btn",
  "gg-map-btn-btn",
  "gg-map-btn-narrow",
  "gg-map-btn-narrow-btn",
];
const PRESSED = { wide: true, narrow: true };
const RELEASED = { wide: false, narrow: false };

test("the Map button of a narrow window looks pressed while the map is open", async () => {
  const page = await openSchedule();
  assert.deepEqual(page.pressed(), RELEASED);

  page.narrowButton.onclick();

  assert.equal(page.mapShown(), true);
  assert.deepEqual(page.pressed(), PRESSED);
});

test("the Map button of a narrow window is released when the map is closed", async () => {
  const page = await openSchedule();

  page.narrowButton.onclick();
  page.narrowButton.onclick();

  assert.equal(page.mapShown(), false);
  assert.deepEqual(page.pressed(), RELEASED);
});

test("the Map button of a wide window still opens and closes the map", async () => {
  const page = await openSchedule();

  page.wideButton.onclick();
  assert.equal(page.mapShown(), true);
  assert.deepEqual(page.pressed(), PRESSED);

  page.wideButton.onclick();
  assert.equal(page.mapShown(), false);
  assert.deepEqual(page.pressed(), RELEASED);
});

test("a map opened in one bar can be closed from the other", async () => {
  const page = await openSchedule();

  page.narrowButton.onclick();
  page.wideButton.onclick();

  assert.equal(page.mapShown(), false);
  assert.deepEqual(page.pressed(), RELEASED);
});

test("aria-pressed on both Map buttons follows the map", async () => {
  const page = await openSchedule();
  assert.deepEqual(page.ariaPressed(), { wide: "false", narrow: "false" });

  page.narrowButton.onclick();
  assert.deepEqual(page.ariaPressed(), { wide: "true", narrow: "true" });

  page.wideButton.onclick();
  assert.deepEqual(page.ariaPressed(), { wide: "false", narrow: "false" });
});

test("no two elements of the Map buttons share an id", async () => {
  const page = await openSchedule();

  assert.deepEqual(page.ids(), BOTH_BUTTONS);
});

["wide", "narrow"].forEach((bar) => {
  test(`a ${bar} bar drawn again gets its Map button back, and only that`, async () => {
    const page = await openSchedule();

    await page.redraw(bar);

    assert.deepEqual(page.ids(), BOTH_BUTTONS);
  });
});
