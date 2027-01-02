import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { OffScreenObserver, readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

const settled = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

// The few DOM methods the grade cards are built and placed with.
class StubElement {
  constructor({ className = "", id = "", label = "" } = {}) {
    Object.assign(this, { className, id, label, children: [], parent: null });
    this.childNodes = [];
    this.placements = 0;
    const classes = new Set();
    this.frame = {
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name),
      },
    };
    this.attachShadow = () => {
      this.shadowRoot = { append: () => {}, querySelector: () => this.frame };
      return this.shadowRoot;
    };
  }

  detach() {
    if (!this.parent) return;
    const siblings = this.parent.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parent = null;
  }

  insertInto(parent, index) {
    this.detach();
    parent.children.splice(index, 0, this);
    this.parent = parent;
    this.placements += 1;
  }

  get nextElementSibling() {
    const siblings = this.parent.children;
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }

  append(child) {
    child.insertInto(this, this.children.length);
  }

  before(sibling) {
    sibling.insertInto(this.parent, this.parent.children.indexOf(this));
  }

  after(sibling) {
    sibling.insertInto(this.parent, this.parent.children.indexOf(this) + 1);
  }

  remove() {
    this.detach();
  }

  querySelectorAll(selector) {
    if (!selector.startsWith(".")) return [];
    return this.children.filter(
      (child) => child.className === selector.slice(1)
    );
  }

  querySelector(selector) {
    return selector === "iframe"
      ? this.frame
      : this.querySelectorAll(selector)[0];
  }
}

// What `template.innerHTML = html` gives the script: the element the markup
// starts with, with its class, id and heading.
const elementFromHtml = (html) =>
  new StubElement({
    className: html.match(/class="([^"]*)"/)[1],
    id: html.match(/id="([^"]*)"/)?.[1],
    label: html.match(/<h3[^>]*>([^<]*)<\/h3>/)?.[1],
  });

// A course's header row on a built schedule, as Schedule Builder lays it out:
// the course's name in a heading, then a menu whose button reads `preference`.
const courseRow = (name, preference) => ({
  innerText: `\t\n${name}\n\t\n${preference} `,
  querySelector: (selector) =>
    selector === "h4" ? { innerText: name } : undefined,
});

// Runs the Schedule Builder content script on a stub built schedule. `show`
// swaps the classes of the schedule in place, as Next and Previous do (a class
// is its name, or its row when its preference matters), and
// `cards` lists the headings of the grade cards under it, top to bottom.
const openSchedulePage = async () => {
  const schedule = new StubElement({ className: "schedule" });
  const column = new StubElement();
  column.append(schedule);
  let rows = [];
  let pageChanged;

  vm.runInNewContext(sidebarScript, {
    window: { addEventListener: () => {} },
    console: { log: () => {} },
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
      createElement: () => ({
        content: {},
        set innerHTML(html) {
          this.content.firstChild = elementFromHtml(html);
        },
      }),
      querySelector: (selector) => {
        if (selector === "#app-container") return {};
        if (selector === "#schedule-courses") return schedule;
        if (selector === "#app-main .col-xs-12") return column;
        if (selector.startsWith("#")) {
          return column.children.find(
            (child) => child.id === selector.slice(1)
          );
        }
        return undefined;
      },
      querySelectorAll: (selector) =>
        selector === "#schedule-courses tr:has(h4)" ? rows : [],
    },
    IntersectionObserver: OffScreenObserver,
    clearTimeout: () => {},
    MutationObserver: function MutationObserver(callback) {
      this.observe = () => {
        pageChanged = callback;
      };
    },
  });
  await settled();

  const portals = () => column.querySelectorAll(".gopher-grades-portal");
  return {
    show: (...classes) => {
      rows = classes.map((row) =>
        typeof row === "string" ? courseRow(row, "Preferred") : row
      );
      pageChanged([]);
    },
    cards: () => portals().map((portal) => portal.label),
    card: (label) => portals().find((portal) => portal.label === label),
    // the schedule itself stays above its cards
    firstElement: () => column.children[0],
  };
};

const CSCI1913 = "CSCI 1913: Introduction to Algorithms";
const MATH1001 = "MATH 1001: Excursions in Mathematics";
const PHYS1001W = "PHYS 1001W: Energy and the Environment";
const PHYS1221 = "PHYS 1221: Introductory Physics";
const CSCI1113 = "CSCI 1113: Introduction to C/C++ Programming";
const MATH1051 = "MATH 1051: Precalculus I";

test("a built schedule gets one grade card per class, in its order", async () => {
  const page = await openSchedulePage();

  page.show(CSCI1913, MATH1001, PHYS1001W, PHYS1221);

  assert.deepEqual(page.cards(), [CSCI1913, MATH1001, PHYS1001W, PHYS1221]);
});

test("heads each grade card with the course's code and title only", async () => {
  const page = await openSchedulePage();

  page.show(
    courseRow(
      "CHEM 1086: Chemistry for the Life Sciences II Laboratory",
      "Preferred"
    ),
    courseRow("CSCI 1933H: Honors Introduction to Algorithms", "Required"),
    courseRow("MATH 1031: College Algebra and Probability", "Excluded")
  );

  assert.deepEqual(page.cards(), [
    "CHEM 1086: Chemistry for the Life Sciences II Laboratory",
    "CSCI 1933H: Honors Introduction to Algorithms",
    "MATH 1031: College Algebra and Probability",
  ]);
});

test("Next drops the cards of classes the new schedule does not have", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1001W, PHYS1221);

  page.show(CSCI1913, PHYS1001W, PHYS1221);

  assert.deepEqual(page.cards(), [CSCI1913, PHYS1001W, PHYS1221]);
});

test("Next puts the card of a new class where the class is in the schedule", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1001W, PHYS1221);

  page.show(CSCI1113, CSCI1913, PHYS1001W, PHYS1221);
  assert.deepEqual(page.cards(), [CSCI1113, CSCI1913, PHYS1001W, PHYS1221]);

  page.show(CSCI1113, CSCI1913, MATH1051, PHYS1221);
  assert.deepEqual(page.cards(), [CSCI1113, CSCI1913, MATH1051, PHYS1221]);
  assert.equal(page.firstElement().className, "schedule");
});

test("Previous brings back the card of a class that returns", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1221);
  page.show(CSCI1913, PHYS1221);

  page.show(CSCI1913, MATH1001, PHYS1221);

  assert.deepEqual(page.cards(), [CSCI1913, MATH1001, PHYS1221]);
});

test("Next keeps the loaded card of a class both schedules have", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1221);
  const loaded = page.card(PHYS1221);

  page.show(CSCI1113, CSCI1913, PHYS1221);

  assert.equal(page.card(PHYS1221), loaded);
});

test("Next leaves the card of a class both schedules have where it is", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1221);

  page.show(CSCI1113, CSCI1913, PHYS1221);
  page.show(CSCI1913, PHYS1221);

  assert.equal(page.card(CSCI1913).placements, 1);
  assert.equal(page.card(PHYS1221).placements, 1);
});

test("Next reorders the cards when the schedule reorders its classes", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1221);

  page.show(MATH1001, PHYS1221, CSCI1913);

  assert.deepEqual(page.cards(), [MATH1001, PHYS1221, CSCI1913]);
  assert.equal(page.firstElement().className, "schedule");
});

test("a card Next moves shows its loading logo again, one left in place does not", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1221);
  const frameOf = (label) => page.card(label).children[0].frame;
  // as each has once its page reported a height
  [CSCI1913, MATH1001, PHYS1221].forEach((label) =>
    frameOf(label).classList.add("loaded")
  );

  page.show(MATH1001, PHYS1221, CSCI1913);

  assert.equal(frameOf(MATH1001).classList.contains("loaded"), false);
  assert.equal(frameOf(CSCI1913).classList.contains("loaded"), true);
});

test("a schedule whose class rows have not loaded yet keeps its cards", async () => {
  const page = await openSchedulePage();
  page.show(CSCI1913, MATH1001, PHYS1221);
  const loaded = page.card(PHYS1221);

  page.show();

  assert.deepEqual(page.cards(), [CSCI1913, MATH1001, PHYS1221]);
  assert.equal(page.card(PHYS1221), loaded);
});

test("a browser-translated heading asks for the class page of its code", async () => {
  const page = await openSchedulePage();
  const frameSrc = (label) => page.card(label).children[0].frame.src;
  // as Chrome's translation to Chinese leaves it: a full-width colon
  const translated = "MATH 8402：数学建模与应用数学方法";

  page.show(translated, CSCI1913);

  assert.equal(
    frameSrc(translated),
    "https://umn.lol/class/MATH8402?static=all"
  );
  assert.equal(frameSrc(CSCI1913), "https://umn.lol/class/CSCI1913?static=all");
});
