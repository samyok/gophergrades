import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { createElement } = require("react");
// eslint-disable-next-line import/no-extraneous-dependencies
const { act, create } = require("react-test-renderer");
const {
  default: SearchResults,
} = require("../components/Search/SearchResults.jsx");

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// What the results ask the browser on mount: a visitor who has not dismissed
// the extension banner and has no motion preference.
globalThis.window = {
  localStorage: { getItem: () => null },
  matchMedia: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
};
const ownerDocument = { defaultView: globalThis.window };

const results = (search) =>
  createElement(SearchResults, {
    search,
    searchResults: null,
    onRetry: () => {},
    pageShown: [false, () => {}],
  });

// A browser translating the page reads an element's text and, when the
// translation arrives, writes it into that same element: only a heading that
// is not reused for the next search is safe from a translation of this one.
test("each search is titled in a heading element of its own", async () => {
  let page;
  await act(() => {
    page = create(results("csci 404"), {
      createNodeMock: () => ({ ownerDocument }),
    });
  });
  const heading = () => page.root.findByType("h1");
  const read = heading();
  assert.deepEqual(heading().children, ["Search Results for “csci 404”"]);

  await act(() => page.update(results("csci 4041")));
  assert.deepEqual(heading().children, ["Search Results for “csci 4041”"]);
  assert.ok(heading() !== read, "the earlier search's heading was reused");

  await act(() => page.update(results("csci 4041 ")));
  assert.deepEqual(heading().children, ["Search Results for “csci 4041”"]);
  await act(() => page.unmount());
});
