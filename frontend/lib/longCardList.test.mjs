import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { createElement } = require("react");
const { renderToString } = require("react-dom/server");
const { ChakraProvider } = require("@chakra-ui/react");
const {
  RouterContext,
} = require("next/dist/shared/lib/router-context.shared-runtime");
const { default: ShowMore } = require("../components/ShowMore.jsx");
const {
  distributionsToCards,
} = require("../components/distributionsToCards.jsx");

const renderList = (length, terms = [], sort = "NONE") => {
  const distributions = Array.from({ length }, (_, i) => ({
    id: i + 1,
    title: `TEST ${i + 1}`,
    href: `/class/TEST${i + 1}`,
    students: 10,
    // every class has a higher average than the one before it
    grades: { A: 6 + i, B: 4 },
    terms,
  }));
  return renderToString(
    createElement(
      RouterContext.Provider,
      { value: { asPath: "/dept/TEST" } },
      createElement(
        ChakraProvider,
        null,
        createElement(
          ShowMore,
          null,
          distributionsToCards(distributions, false, sort)
        )
      )
    )
  );
};

test("a list too long to draw in full still links every entry", () => {
  const html = renderList(60);
  const links = new Set(html.match(/href="\/class\/TEST\d+"/g));
  assert.equal(links.size, 60);
  assert.match(html, /Show charts for/);
});

test("every card title in a long list is a level 2 heading", () => {
  const headings = [...renderList(60).matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)];
  assert.deepEqual(
    headings.map(([, title]) => title),
    Array.from({ length: 60 }, (_, i) => `TEST ${i + 1}`)
  );
});

test("a list sorted by GPA still links every entry, highest GPA first", () => {
  const html = renderList(60, [], "HIGHEST_GPA");
  const links = html.match(/href="\/class\/TEST\d+"/g);
  assert.equal(new Set(links).size, 60);
  assert.equal(links[0], 'href="/class/TEST60"');
  assert.equal(links.at(-1), 'href="/class/TEST1"');
});

test("a short list has no Show more control", () => {
  const html = renderList(25);
  assert.equal(new Set(html.match(/href="\/class\/TEST\d+"/g)).size, 25);
  assert.doesNotMatch(html, /Show charts for/);
});

test("each expand button names its own card and reports that it is closed", () => {
  const terms = [1213, 1219].map((term) => ({
    term,
    students: 5,
    grades: { A: 3, B: 2 },
  }));
  const buttons = renderList(3, terms).match(
    /<button[^>]*aria-expanded[^>]*>/g
  );
  assert.deepEqual(
    buttons.map((button) => button.match(/aria-label="([^"]*)"/)[1]),
    ["TEST 1", "TEST 2", "TEST 3"].map((title) => `Show terms for ${title}`)
  );
  buttons.forEach((button) => assert.match(button, /aria-expanded="false"/));
});

test("both Show more buttons get a 44px tall touch area", () => {
  const html = renderList(60);
  const buttons = html.match(/<button[^>]*>Show (charts for|all)/g);
  assert.equal(buttons.length, 2);
  buttons.forEach((button) => {
    const className = button.match(/class="[^"]*(css-[\w-]+)"/)[1];
    const [, touchRules] = html.match(
      new RegExp(
        `@media \\(pointer: coarse\\)\\{\\.${className}::after\\{([^}]*)\\}`
      )
    );
    const [above, below] = ["top", "bottom"].map((side) =>
      Number(touchRules.match(new RegExp(`${side}:-(\\d+)px`))[1])
    );
    // 32px button; a 1px border on each side takes up part of the extension
    assert.ok(32 + above + below - 2 >= 44, touchRules);
  });
});
