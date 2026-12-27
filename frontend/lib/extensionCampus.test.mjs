import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { loadPlotter } from "./plotterPage.mjs";

const sidebarScript = readFileSync(
  new URL("../../chrome-extension/sidebar/sidebar.js", import.meta.url),
  "utf8"
);

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// Runs the Schedule Builder content script on a stub course list holding one
// class, SOC 1101, and returns the URLs of the grade frames it embeds.
// `breadcrumb` is the page's first breadcrumb and `stored` what Schedule
// Builder keeps in localStorage.
const framesEmbedded = async ({ breadcrumb, stored }) => {
  const frames = [];
  const panelBody = {
    querySelector: () => (frames.length ? {} : null),
    prepend: (container) => frames.push(container.frame.src),
  };
  const course = {
    querySelector: (selector) =>
      selector === "a[name]" ? { getAttribute: () => "SOC1101" } : panelBody,
  };
  const elements = {
    "#app-container": {},
    ".app-crumbs .breadcrumb li": breadcrumb && { innerText: breadcrumb },
    ".course-list-results": {
      querySelectorAll: () => [{ parentElement: course }],
    },
  };
  const observers = [];

  vm.runInNewContext(sidebarScript, {
    window: { addEventListener: () => {} },
    console: { log: () => {} },
    setTimeout: () => {},
    clearTimeout: () => {},
    localStorage: {
      getItem: () => (stored ? JSON.stringify(stored) : null),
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
      createElement: () => {
        const frame = {};
        const container = {
          frame,
          childNodes: [],
          querySelector: () => frame,
          attachShadow: () => ({ append: () => {} }),
        };
        return { content: { firstChild: container } };
      },
      querySelector: (selector) => elements[selector],
    },
    MutationObserver: function MutationObserver(callback) {
      this.observe = () => observers.push(callback);
    },
  });
  await settled();
  observers.forEach((callback) => callback([]));
  return frames;
};

const twinCitiesGrades = ["https://umn.lol/class/SOC1101?static=all"];

test("Twin Cities classes get their grades", async () => {
  assert.deepEqual(
    await framesEmbedded({ breadcrumb: "Twin Cities" }),
    twinCitiesGrades
  );
});

test("a class at another campus does not get the Twin Cities class with its code", async () => {
  const frames = await Promise.all(
    ["Duluth", "Morris", "Crookston", "Rochester"].map((breadcrumb) =>
      framesEmbedded({ breadcrumb })
    )
  );

  assert.deepEqual(frames, [[], [], [], []]);
});

test("a narrow page, whose breadcrumbs do not name the campus, uses the stored one", async () => {
  const stored = { campus: "UMNDL", institution: "UMNDL" };

  assert.deepEqual(
    await framesEmbedded({ breadcrumb: "Subjects", stored }),
    []
  );
  assert.deepEqual(await framesEmbedded({ stored }), []);
});

test("the breadcrumb wins over a stored campus the page has moved on from", async () => {
  const stored = { campus: "UMNTC", institution: "UMNTC" };

  assert.deepEqual(await framesEmbedded({ breadcrumb: "Duluth", stored }), []);
});

test("a first visit, with nothing stored, is Twin Cities", async () => {
  assert.deepEqual(
    await framesEmbedded({ breadcrumb: "Subjects" }),
    twinCitiesGrades
  );
});

const monday = {
  monday: true,
  start_time: 32700,
  end_time: 35700,
  room: { building: "Lind Hall" },
};

test("a class number is looked up again at another institution", async () => {
  const requested = [];
  const context = loadPlotter({
    fetch: async (url) => {
      requested.push(new URL(url).searchParams.get("institution"));
      return { json: async () => [{ id: 46030, meetings: [monday] }] };
    },
  });
  const api = vm.runInContext("SBAPI", context);

  await api.fetchSectionInformation([46030], 1273, {
    campus: "UMNDL",
    institution: "UMNDL",
  });
  await api.fetchSectionInformation([46030], 1273, {
    campus: "UMNTC",
    institution: "UMNTC",
  });
  await api.fetchSectionInformation([46030], 1273, {
    campus: "UMNTC",
    institution: "UMNTC",
  });

  assert.deepEqual(requested, ["UMNDL", "UMNTC"]);
});
