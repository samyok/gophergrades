import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { createElement } = require("react");
const { renderToString } = require("react-dom/server");
const { ChakraProvider } = require("@chakra-ui/react");
const { default: SmallSections } = require("../components/SmallSections.jsx");

const renderList = (length, variant) =>
  renderToString(
    createElement(
      ChakraProvider,
      null,
      createElement(SmallSections, {
        variant,
        rows: Array.from({ length }, (_, i) => ({
          id: `x${i + 1}`,
          name: `Instructor ${i + 1}`,
          href: `/inst/${i + 1}`,
          terms: [{ term: 1259, sections: 1, students: 3 }],
        })),
      })
    )
  );

test("a list collapsed on phones still links every instructor", () => {
  const html = renderList(84);
  assert.equal(new Set(html.match(/href="\/inst\/\d+"/g)).size, 84);
  assert.match(html, /74 more instructors/);
  assert.match(html, /<button[^>]*>Show all/);
});

test("a collapsed list shows every instructor without JavaScript", () => {
  assert.match(
    renderList(84),
    /<noscript><style>\.small-sections-row\{display:grid!important\}\.small-sections-control\{display:none!important\}<\/style><\/noscript>/
  );
  assert.doesNotMatch(renderList(10), /<noscript>/);
});

test("a short list has no Show all control", () => {
  const html = renderList(10);
  assert.equal(new Set(html.match(/href="\/inst\/\d+"/g)).size, 10);
  assert.doesNotMatch(html, /Show all/);
});

test("a collapsed list of an instructor's classes counts classes", () => {
  assert.match(renderList(84, "classes"), /74 more classes/);
  assert.match(renderList(11, "classes"), /1 more class</);
});
