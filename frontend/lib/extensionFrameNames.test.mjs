import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// A page element the script adds grade frames to: `frames` lists the frames
// placed in it, and `parts` are the elements its selectors find.
const element = (parts = {}) => {
  const frames = [];
  const place = (container) => frames.push(container.frame);
  return {
    frames,
    append: place,
    prepend: place,
    querySelector: (selector) => parts[selector],
    querySelectorAll: (selector) => parts[selector] ?? [],
    ...parts,
  };
};

// Runs the Schedule Builder content script on a stub page whose selectors
// find `elements`, with the option to show the graphs on.
const openPage = async (elements) => {
  vm.runInNewContext(sidebarScript, {
    window: { addEventListener: () => {} },
    console: { log: () => {} },
    setTimeout: () => {},
    clearTimeout: () => {},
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
      documentElement: { dataset: { ggCampus: "UMNTC" } },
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
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });
  await settled();
};

const names = (...places) =>
  places.flatMap(({ frames }) => frames.map(({ title }) => title));

// A section on a class's page, with its table's fourth cell reading
// `instructors`; `cellParts` are the elements that cell's selectors find.
const section = (instructors, cellParts) => {
  const table = element();
  const panel = element({
    "table tbody tr td:nth-of-type(4)": element({
      innerText: instructors,
      ...cellParts,
    }),
    ".table-responsive": table,
  });
  return { panel, table };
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

  await openPage({
    "#crse-info": courseInfo,
    ".panel-body": sections.map(({ panel }) => panel),
  });

  assert.deepEqual(names(courseInfo, ...sections.map(({ table }) => table)), [
    "Grades for PSY 1001",
    "Grades for PSY 1001, instructors named Meredith",
    "Grades for PSY 1001, instructors named Murad",
    "Grades for PSY 1001, instructors named Cunningham",
  ]);
});

test("shows a section with no instructor the extension's own notice, not a page of the site", async () => {
  const courseInfo = element({
    h2: { innerText: "MATH 1271: Calculus I" },
  });
  const sections = [
    section("David Luo\n"),
    section("None listed.\n", { ".text-muted": {} }),
  ];

  await openPage({
    "#crse-info": courseInfo,
    ".panel-body": sections.map(({ panel }) => panel),
  });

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
        src: "https://umn.lol/class/MATH1271?static=Luo",
      },
      {
        title: "Grades for MATH 1271: no instructor listed",
        src: "sidebar/noInstructor.html?course=MATH%201271",
      },
    ]
  );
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

  await openPage({
    ".course-list-results": element({
      ".panel": courses.map(({ panel }) => panel),
    }),
  });

  assert.deepEqual(names(...courses.map(({ body }) => body)), [
    "Grades for PSY 1001",
    "Grades for PSY 3011",
  ]);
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
