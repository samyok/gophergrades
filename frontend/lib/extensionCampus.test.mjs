import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { loadPlotter, twinCities } from "./plotterPage.mjs";
import { OffScreenObserver, readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// Runs the Schedule Builder content script on a stub course list holding one
// class, SOC 1101, at a campus and returns the URLs of the grade frames it
// embeds.
const framesEmbedded = async (campus) => {
  const frames = [];
  const panelBody = {
    querySelector: () => (frames.length ? {} : null),
    prepend: (container) => frames.push(container.frame.src),
  };
  const parts = {
    "a[name]": { getAttribute: () => "SOC1101" },
    ".panel-heading": { innerText: "SOC 1101: Law, Crime, & Punishment" },
    ".panel-body": panelBody,
  };
  const course = { querySelector: (selector) => parts[selector] };
  const elements = {
    "#app-container": {},
    ".course-list-results": {
      querySelectorAll: () => [{ parentElement: course }],
    },
  };
  const observers = [];
  const timers = [];

  vm.runInNewContext(sidebarScript, {
    window: { addEventListener: () => {} },
    console: { log: () => {} },
    setTimeout: (callback) => timers.push(callback),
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
      documentElement: { dataset: { ggCampus: campus } },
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
    IntersectionObserver: OffScreenObserver,
    MutationObserver: function MutationObserver(callback) {
      this.observe = () => observers.push(callback);
    },
  });
  await settled();
  observers.forEach((callback) => callback([]));
  // the course list has been still for long enough
  timers.forEach((callback) => callback());
  return frames;
};

test("Twin Cities classes get their grades", async () => {
  assert.deepEqual(await framesEmbedded("UMNTC"), [
    "https://umn.lol/class/SOC1101?static=all",
  ]);
});

test("a class at another campus does not get the Twin Cities class with its code", async () => {
  const frames = await Promise.all(
    ["UMNDL", "UMNMO", "UMNCR", "UMNRO"].map(framesEmbedded)
  );

  assert.deepEqual(frames, [[], [], [], []]);
});

const campusScript = readFileSync(
  new URL("../../chrome-extension/sidebar/campus.js", import.meta.url),
  "utf8"
);

test("the page's campus is published, and again when Schedule Builder changes it", () => {
  const dataset = {};
  const listeners = {};
  const Application = {
    campus: "UMNRO",
    term: 1273,
    ajax_in_progress: false,
    on: (event, listener) => {
      listeners[event] = listener;
    },
  };
  vm.runInNewContext(campusScript, {
    document: { documentElement: { dataset } },
    SB2: {
      Application,
      campuses: {
        UMNRO: { institution: "UMNTC" },
        UMNDL: { institution: "UMNDL" },
      },
    },
  });
  assert.deepEqual(dataset, {
    ggCampus: "UMNRO",
    ggInstitution: "UMNTC",
    ggLoading: "false",
    ggTerm: "1273",
  });

  Application.campus = "UMNDL";
  listeners.campus();
  assert.deepEqual(dataset, {
    ggCampus: "UMNDL",
    ggInstitution: "UMNDL",
    ggLoading: "false",
    ggTerm: "1273",
  });
});

test("the page's term is published, and again when Schedule Builder changes it", () => {
  const dataset = {};
  const listeners = {};
  const Application = {
    campus: "UMNTC",
    term: 1273,
    ajax_in_progress: false,
    on: (event, listener) => {
      listeners[event] = listener;
    },
  };
  vm.runInNewContext(campusScript, {
    document: { documentElement: { dataset } },
    SB2: { Application, campuses: { UMNTC: { institution: "UMNTC" } } },
  });
  assert.equal(dataset.ggTerm, "1273");

  Application.term = 1279;
  listeners.term();
  assert.equal(dataset.ggTerm, "1279");
});

test("the map asks for the published term on a page without breadcrumbs", async () => {
  const requested = [];
  const context = loadPlotter({
    term: "1279",
    querySelector: () => null,
    fetch: async (url) => {
      requested.push(new URL(url).searchParams.get("term"));
      return { json: async () => [] };
    },
  });
  const api = vm.runInContext("SBAPI", context);

  await api.fetchSectionInformation(
    [46030],
    Number(context.getTermStrm()),
    twinCities
  );
  assert.deepEqual(requested, ["1279"]);
});

const monday = {
  monday: true,
  start_time: 32700,
  end_time: 35700,
  room: { building: "Lind Hall" },
};

test("whether Schedule Builder is waiting for data is published each time it starts and stops", () => {
  const dataset = {};
  const listeners = {};
  const Application = {
    campus: "UMNTC",
    ajax_in_progress: false,
    on: (event, listener) => {
      listeners[event] = listener;
    },
  };
  vm.runInNewContext(campusScript, {
    document: { documentElement: { dataset } },
    SB2: { Application, campuses: { UMNTC: { institution: "UMNTC" } } },
  });
  assert.equal(dataset.ggLoading, "false");

  Application.ajax_in_progress = true;
  listeners.ajax();
  assert.equal(dataset.ggLoading, "true");

  Application.ajax_in_progress = false;
  listeners.ajax();
  assert.equal(dataset.ggLoading, "false");
});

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
