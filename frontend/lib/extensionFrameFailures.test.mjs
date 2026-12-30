import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// Runs the Schedule Builder content script on a stub class search listing one
// class, or on a stub built schedule of one class when `schedule` is set, and
// returns the grade frame it adds. `scrollTo` brings the frame on screen,
// `load` is the frame's `load` event, `report` is its page reporting a height,
// and `after` lets that many milliseconds pass. `hidden` tells whether the
// frame was given up on, `cardHidden` the same of the schedule's card.
const openPage = async ({ schedule = false } = {}) => {
  const containers = [];
  const timers = [];
  const listeners = {};
  let now = 0;
  let onScreen = false;
  let watching;
  let seen;

  const place = (container) => containers.push(container);
  // the card of the class on a built schedule, already in its place
  const portal = {
    inert: false,
    querySelector: () => containers[0],
    append: place,
  };
  const classRow = {
    querySelector: (selector) =>
      ({
        "a[name]": { getAttribute: () => "CSCI1133" },
        ".panel-heading": { innerText: "CSCI 1133: Intro to Programming" },
        ".panel-body": { prepend: place, querySelector: () => containers[0] },
        h4: { innerText: "CSCI 1133: Intro to Programming" },
      }[selector]),
  };
  const column = { querySelector: () => portal, querySelectorAll: () => [] };
  const elements = schedule
    ? {
        "#schedule-courses": {},
        "#app-main .col-xs-12": column,
        "#CSCI1133": portal,
      }
    : {
        ".course-list-results": {
          querySelectorAll: () => [{ parentElement: classRow }],
        },
      };
  const look = () => {
    const target = containers.find((container) => watching?.has(container));
    if (onScreen && target) seen([{ isIntersecting: true, target }]);
  };

  vm.runInNewContext(sidebarScript, {
    window: {
      addEventListener: (type, listener) => {
        listeners[type] = listener;
      },
    },
    console: { log: () => {} },
    setTimeout: (callback, delay) => timers.push({ callback, at: now + delay }),
    clearTimeout: (id) => {
      if (id) timers[id - 1].done = true;
    },
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: {
          get: async () => ({ settings: { "sb:displayGraphsInline": true } }),
        },
        onChanged: { addListener: () => {} },
      },
    },
    document: {
      documentElement: { dataset: { ggCampus: "UMNTC", ggLoading: "false" } },
      // what `template.innerHTML = html` gives the script: the container of
      // the grade frame
      createElement: () => ({
        content: {},
        set innerHTML(html) {
          const classes = new Set();
          const container = {
            inert: false,
            childNodes: [],
            closest: () => (schedule ? portal : null),
            attachShadow: () => ({ append: () => {} }),
          };
          const frame = {
            contentWindow: {},
            style: {},
            classList: {
              add: (name) => classes.add(name),
              remove: (name) => classes.delete(name),
              contains: (name) => classes.has(name),
            },
            getRootNode: () => ({ host: container }),
          };
          container.querySelector = () => frame;
          container.shadowRoot = { querySelector: () => frame };
          this.content.firstChild = container;
        },
      }),
      querySelector: (selector) => elements[selector],
      querySelectorAll: (selector) => {
        if (selector === ".gopher-grades-container") return containers;
        return selector === "#schedule-courses tr:has(h4)" ? [classRow] : [];
      },
    },
    // as in the browser, a frame that is on screen when the script starts to
    // watch it is reported at once
    IntersectionObserver: function IntersectionObserver(callback) {
      watching = new Set();
      seen = callback;
      this.observe = (target) => {
        watching.add(target);
        look();
      };
      this.unobserve = (target) => watching.delete(target);
    },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });
  await settled();

  const after = (milliseconds) => {
    now += milliseconds;
    timers
      .filter((timer) => timer.at <= now && !timer.done)
      .forEach((timer) => {
        Object.assign(timer, { done: true });
        timer.callback();
      });
  };
  // the script adds the frame once the page has been still for a moment
  after(100);
  const [container] = containers;
  const frame = container.shadowRoot.querySelector();
  return {
    after,
    scrollTo: () => {
      onScreen = true;
      look();
    },
    load: () => frame.onload(),
    report: (height = 130) =>
      listeners.message({
        origin: "https://umn.lol",
        source: frame.contentWindow,
        data: { height },
      }),
    hidden: () => container.inert,
    cardHidden: () => portal.inert,
    logoStill: () => frame.classList.contains("loaded"),
  };
};

test("hides a frame whose load brought no page of the site: a browser error page or a server error", async () => {
  const page = await openPage();
  page.scrollTo();

  page.load();
  page.after(999);
  assert.equal(page.hidden(), false);
  page.after(1);

  assert.equal(page.hidden(), true);
});

test("hides a frame on screen whose request is never answered", async () => {
  const page = await openPage();
  page.scrollTo();

  page.after(9999);
  assert.equal(page.hidden(), false);
  page.after(1);

  assert.equal(page.hidden(), true);
});

test("keeps a frame whose page reports its height, and stops its loading logo", async () => {
  const page = await openPage();
  page.scrollTo();

  page.load();
  page.report();
  page.after(60000);

  assert.equal(page.hidden(), false);
  assert.equal(page.logoStill(), true);
});

test("leaves the loading logo moving when a frame loads something that is not a page of the site", async () => {
  const page = await openPage();
  page.scrollTo();

  page.load();

  assert.equal(page.logoStill(), false);
});

test("gives a frame that loads late its whole second to report, not what was left of the first wait", async () => {
  const page = await openPage();
  page.scrollTo();

  page.after(9500);
  page.load();
  page.after(999);
  assert.equal(page.hidden(), false);
  page.after(1);

  assert.equal(page.hidden(), true);
});

test("keeps a slow frame whose page arrives before the wait ends", async () => {
  const page = await openPage();
  page.scrollTo();

  page.after(8000);
  page.load();
  page.report();
  page.after(60000);

  assert.equal(page.hidden(), false);
});

test("shows a hidden frame again when its page arrives after all", async () => {
  const page = await openPage();
  page.scrollTo();
  page.after(10000);
  assert.equal(page.hidden(), true);

  page.load();
  page.report();
  page.after(60000);

  assert.equal(page.hidden(), false);
});

test("does not give up on a frame that is off screen, where its page cannot report a height", async () => {
  const page = await openPage();

  page.load();
  page.after(60000);
  assert.equal(page.hidden(), false);

  // its page is drawn, and reports, once the frame is on screen
  page.scrollTo();
  page.after(999);
  assert.equal(page.hidden(), false);
  page.after(1);
  assert.equal(page.hidden(), true);
});

test("hides the card of a built schedule with its frame, and shows both again", async () => {
  const page = await openPage({ schedule: true });
  page.scrollTo();

  page.load();
  page.after(1000);
  assert.deepEqual([page.hidden(), page.cardHidden()], [true, true]);

  page.report();
  assert.deepEqual([page.hidden(), page.cardHidden()], [false, false]);
});
