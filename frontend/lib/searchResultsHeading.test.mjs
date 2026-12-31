import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { createElement } = require("react");
const { renderToString } = require("react-dom/server");
const { ChakraProvider, Heading } = require("@chakra-ui/react");
const {
  default: SearchResults,
  SearchTitle,
} = require("../components/Search/SearchResults.jsx");

// A page as the class, department and instructor pages build it: the search
// results first, then the page's own title.
const renderPage = ({ search, showPage }) =>
  renderToString(
    createElement(
      ChakraProvider,
      null,
      createElement(SearchResults, {
        search,
        searchResults: null,
        onRetry: () => {},
        pageShown: [showPage, () => {}],
      }),
      createElement(Heading, { as: "h1" }, "CSCI 2021")
    )
  );

const headings = (html) =>
  [
    ...html
      .replace(/<style[^>]*>.*?<\/style>/g, "")
      .matchAll(/<(h[1-6])[^>]*>(.*?)<\/\1>/g),
  ].map(([, level, content]) => `${level}: ${content.replace(/<[^>]*>/g, "")}`);

test("a page with no search has only its own headings", () => {
  assert.deepEqual(headings(renderPage({ search: "", showPage: true })), [
    "h1: CSCI 2021",
  ]);
});

test("an open search is titled and says that it is loading", () => {
  assert.deepEqual(
    headings(renderPage({ search: "csci", showPage: false })).slice(0, 2),
    ["h1: Search Results for “csci”", "h2: Loading..."]
  );
});

// Browser translation replaces text nodes; React can only keep updating a
// heading that it wrote as one of them.
test("the search title is a single text node", () => {
  const html = renderPage({ search: "csci", showPage: false });
  assert.match(html, /<h1[^>]*>Search Results for “csci”<\/h1>/);
});

// A translation that arrives late is written over the heading it was read
// from: only a heading that is not reused can keep showing the latest search.
test("each search gets a search title of its own", () => {
  const titleKey = (search) => SearchTitle({ search, as: "h1" }).key;
  assert.ok(titleKey("csci 404"));
  assert.notEqual(titleKey("csci 404"), titleKey("csci 4041"));
  assert.equal(titleKey("csci 4041"), titleKey("csci 4041 "));
});
