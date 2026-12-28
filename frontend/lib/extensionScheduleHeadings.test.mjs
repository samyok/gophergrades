import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// A course's header row on a built schedule, as Schedule Builder lays it out:
// the course's name in a heading, then a menu whose button reads `preference`.
const courseRow = (name, preference) => ({
  innerText: `\t\n${name}\n\t\n${preference} `,
  querySelector: (selector) =>
    selector === "h4" ? { innerText: name } : undefined,
});

// Runs the Schedule Builder content script, with graphs turned on, on a stub
// Twin Cities page showing a built schedule of `rows`, and returns the heading
// of each grade card it adds below the schedule.
const cardHeadings = async (rows) => {
  const added = [];
  const add = (portal) => added.push(portal.html);
  // the column below the schedule: empty, so each card goes after the last
  const cards = {
    append: add,
    querySelector: () => undefined,
    querySelectorAll: () => [],
  };
  const elements = {
    "#app-container": {},
    "#schedule-courses": {},
    "#app-main .col-xs-12": cards,
  };
  // what the script's templates turn into: a card, or the frame inside one
  const template = () => {
    const node = {
      childNodes: [],
      append: () => {},
      after: add,
      querySelector: (selector) => (selector === "iframe" ? {} : undefined),
      attachShadow: () => ({ append: () => {} }),
    };
    return {
      set innerHTML(html) {
        node.html = html;
      },
      content: { firstChild: node },
    };
  };
  vm.runInNewContext(sidebarScript, {
    window: { addEventListener: () => {} },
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
      createElement: template,
      querySelector: (selector) => elements[selector],
      querySelectorAll: (selector) =>
        selector === "#schedule-courses tr:has(h4)" ? rows : [],
    },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });
  await settled();
  return added.map(
    (html) => html.match(/<h3 class="portal-label">([^<]*)<\/h3>/)[1]
  );
};

test("heads each schedule grade card with the course's code and title only", async () => {
  assert.deepEqual(
    await cardHeadings([
      courseRow(
        "CHEM 1086: Chemistry for the Life Sciences II Laboratory",
        "Preferred"
      ),
      courseRow("CSCI 1933H: Honors Introduction to Algorithms", "Required"),
      courseRow("MATH 1031: College Algebra and Probability", "Excluded"),
    ]),
    [
      "CHEM 1086: Chemistry for the Life Sciences II Laboratory",
      "CSCI 1933H: Honors Introduction to Algorithms",
      "MATH 1031: College Algebra and Probability",
    ]
  );
});
