import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { OffScreenObserver, readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// A page element the script adds grade frames to: `frames` lists the frames
// placed in it, and `parts` are the elements its selectors find. As on the
// page, it reports a frame it already holds.
const element = (parts = {}) => {
  const frames = [];
  const place = (container) => frames.push(container.frame);
  return {
    frames,
    append: place,
    prepend: place,
    querySelector: (selector) =>
      selector === ".gopher-grades-container" ? frames[0] : parts[selector],
    querySelectorAll: (selector) => parts[selector] ?? [],
    ...parts,
  };
};

// Runs the Schedule Builder content script on a stub page whose selectors
// find `elements`, with the option to show the graphs on. Schedule Builder is
// still waiting for data when `loading` is "true". Returns the page: `change`
// tells the script the page changed, and `wait` lets the waits it started end.
const openPage = async (elements, loading = "false") => {
  const dataset = { ggCampus: "UMNTC", ggLoading: loading };
  const observers = new Set();
  const timers = new Map();
  let lastTimer = 0;
  const page = {
    dataset,
    change: () => observers.forEach((callback) => callback([])),
    wait: () => {
      const due = [...timers.values()];
      timers.clear();
      due.forEach((callback) => callback());
    },
  };
  vm.runInNewContext(sidebarScript, {
    window: { addEventListener: () => {} },
    console: { log: () => {} },
    setTimeout: (callback) => {
      lastTimer += 1;
      timers.set(lastTimer, callback);
      return lastTimer;
    },
    clearTimeout: (timer) => timers.delete(timer),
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
      documentElement: { dataset },
      // what `template.innerHTML = html` gives the script: the container of
      // one grade frame, or the card of a class on a built schedule
      createElement: () => ({
        content: {},
        set innerHTML(html) {
          const frame = {};
          this.content.firstChild = {
            ...element({ iframe: html.includes("<iframe") && frame }),
            frame,
            childNodes: [],
            attachShadow: () => ({ append: () => {} }),
          };
        },
      }),
      querySelector: (selector) => elements[selector],
      querySelectorAll: (selector) => elements[selector] ?? [],
    },
    IntersectionObserver: OffScreenObserver,
    MutationObserver: function MutationObserver(callback) {
      this.observe = () => observers.add(callback);
    },
  });
  await settled();
  return page;
};

const names = (...places) =>
  places.flatMap(({ frames }) => frames.map(({ title }) => title));

// A section on a class's page, with its meeting table's fourth cell reading
// `instructors`. `reserved` is its table of reserved seats, which the page
// puts above the meeting table; `cellParts` are the elements the cell's
// selectors find.
const section = (instructors, reserved, cellParts) => {
  const table = element();
  const panel = element({
    "table tbody tr td:nth-of-type(4)": {
      ...element(cellParts),
      innerText: instructors,
      closest: (selector) => selector === ".table-responsive" && table,
    },
    ".table-responsive": reserved ?? table,
  });
  return { panel, table, reserved };
};

test("names the frames on a class's page after the class and the last name each one shows", async () => {
  const courseInfo = element({
    h2: { innerText: "PSY 1001: Introduction to Psychology" },
  });
  const sections = [
    section("Liza Meredith\n"),
    section("Mariam Murad\n"),
    section("Kayleigh Fenton\nNatalie Cunningham\n"),
  ];

  const page = await openPage({
    "#crse-info": courseInfo,
    ".panel-body": sections.map(({ panel }) => panel),
  });
  page.wait();

  assert.deepEqual(names(courseInfo, ...sections.map(({ table }) => table)), [
    "Grades for PSY 1001",
    "Grades for PSY 1001, instructors named Meredith",
    "Grades for PSY 1001, instructors named Murad",
    "Grades for PSY 1001, instructors named Fenton or Cunningham",
  ]);
});

test("shows a section with no instructor the extension's own notice, not a page of the site", async () => {
  const courseInfo = element({
    h2: { innerText: "MATH 1271: Calculus I" },
  });
  const sections = [
    section("David Luo\n"),
    section("None listed.\n", undefined, { ".text-muted": {} }),
  ];

  const page = await openPage({
    "#crse-info": courseInfo,
    ".panel-body": sections.map(({ panel }) => panel),
  });
  page.wait();

  const frames = [courseInfo, ...sections.map(({ table }) => table)].flatMap(
    (place) => place.frames
  );
  assert.deepEqual(
    frames.map(({ title, src }) => ({ title, src })),
    [
      {
        title: "Grades for MATH 1271",
        src: "https://umn.lol/class/MATH1271?static=all",
      },
      {
        title: "Grades for MATH 1271, instructors named Luo",
        src: "https://umn.lol/class/MATH1271?static=Luo&instructors=David%20Luo",
      },
      {
        title: "Grades for MATH 1271: no instructor listed",
        src: "sidebar/noInstructor.html?course=MATH%201271",
      },
    ]
  );
});

test("a section with reserved seats gets its frame under the meeting table", async () => {
  const courseInfo = element({
    h2: { innerText: "SPAN 1001: Beginning Spanish" },
  });
  const { panel, table, reserved } = section("Sara Mack\n", element());

  const page = await openPage({
    "#crse-info": courseInfo,
    ".panel-body": [panel],
  });
  page.wait();

  assert.deepEqual(names(table), [
    "Grades for SPAN 1001, instructors named Mack",
  ]);
  assert.deepEqual(names(reserved), []);
});

test("a co-taught section asks for each of its instructors, in the order listed", async () => {
  const courseInfo = element({
    h2: { innerText: "BIOL 1003: Evolution and Biology of Sex" },
  });
  const sections = [
    section("Kristina Prescott\nSarah Hammarlund\n"),
    section("Sarah Hammarlund\n"),
  ];

  const page = await openPage({
    "#crse-info": courseInfo,
    ".panel-body": sections.map(({ panel }) => panel),
  });
  page.wait();

  assert.deepEqual(
    sections.map(({ table }) => table.frames[0].src),
    [
      "https://umn.lol/class/BIOL1003?static=Hammarlund&instructors=Kristina%20Prescott,Sarah%20Hammarlund",
      "https://umn.lol/class/BIOL1003?static=Hammarlund&instructors=Sarah%20Hammarlund",
    ]
  );
});

test("sections on a class's page get their frames once Schedule Builder has stopped loading and redrawing them", async () => {
  const courseInfo = element({
    h2: { innerText: "PSY 1001: Introduction to Psychology" },
  });
  const { panel, table } = section("Liza Meredith\n");
  const framed = () => [courseInfo.frames.length, table.frames.length];

  const page = await openPage(
    { "#app-container": {}, "#crse-info": courseInfo, ".panel-body": [panel] },
    "true"
  );
  assert.deepEqual(framed(), [1, 0], "none as soon as the page is drawn");

  page.wait();
  assert.deepEqual(framed(), [1, 0], "none while more sections may arrive");

  page.dataset.ggLoading = "false";
  page.change();
  assert.deepEqual(framed(), [1, 0], "none before the redraw has passed");

  page.wait();
  assert.deepEqual(framed(), [1, 1]);
});

test("names each frame in a course list after its class", async () => {
  const course = (id, heading) => {
    const body = element();
    const entry = element({
      "a[name]": { getAttribute: () => id },
      ".panel-heading": { innerText: heading },
      ".panel-body": body,
    });
    return { body, panel: { parentElement: entry } };
  };
  const courses = [
    course("PSY1001", " PSY 1001: Introduction to Psychology "),
    course("PSY3011", " PSY 3011: Introduction to Learning and Behavior "),
  ];

  const page = await openPage({
    ".course-list-results": element({
      ".panel": courses.map(({ panel }) => panel),
    }),
  });
  page.wait();

  assert.deepEqual(names(...courses.map(({ body }) => body)), [
    "Grades for PSY 1001",
    "Grades for PSY 3011",
  ]);
});

test("a course list gets its frames once Schedule Builder has stopped loading and redrawing it", async () => {
  const body = element();
  const entry = element({
    "a[name]": { getAttribute: () => "PSY1001" },
    ".panel-heading": { innerText: " PSY 1001: Introduction to Psychology " },
    ".panel-body": body,
  });

  const page = await openPage(
    {
      "#app-container": {},
      ".course-list-results": element({
        ".panel": [{ parentElement: entry }],
      }),
    },
    "true"
  );
  page.wait();
  assert.equal(body.frames.length, 0, "none while more classes may arrive");

  page.dataset.ggLoading = "false";
  page.change();
  assert.equal(body.frames.length, 0, "none before the redraw has passed");

  page.wait();
  assert.equal(body.frames.length, 1);
});

test("names each frame on a built schedule after its class", async () => {
  const column = {
    cards: [],
    querySelector: () => undefined,
    querySelectorAll: () => [],
    append(card) {
      this.cards.push(card);
    },
  };
  const row = (name) => element({ h4: { innerText: name } });

  await openPage({
    "#schedule-courses": {},
    "#schedule-courses tr:has(h4)": [
      row("CSCI 1913: Introduction to Algorithms"),
    ],
    "#app-main .col-xs-12": column,
  });

  assert.deepEqual(names(...column.cards), ["Grades for CSCI 1913"]);
});
