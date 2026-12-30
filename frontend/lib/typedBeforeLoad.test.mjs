import assert from "node:assert/strict";
import { test } from "node:test";
// eslint-disable-next-line import/no-extraneous-dependencies
import { Window } from "happy-dom";
import require from "./requireComponent.mjs";

const window = new Window({ url: "https://umn.lol/" });
Object.assign(globalThis, {
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
  // the search the kept text starts is not part of this test
  fetch: () => new Promise(() => {}),
});

const { act, createElement } = require("react");
const { renderToString } = require("react-dom/server");
const { hydrateRoot } = require("react-dom/client");
const { ChakraProvider } = require("@chakra-ui/react");
const {
  RouterContext,
} = require("next/dist/shared/lib/router-context.shared-runtime");
const { default: SearchBar } = require("../components/Search/SearchBar.jsx");
const { useSearch } = require("../components/Search/useSearch.jsx");

const router = {
  pathname: "/",
  query: {},
  asPath: "/",
  events: { on: () => {}, off: () => {} },
  replace: () => Promise.resolve(true),
};

const Page = () => {
  const { inputRef, search, handleChange } = useSearch();
  return createElement(SearchBar, {
    inputRef,
    value: search,
    onChange: handleChange,
  });
};
const page = createElement(
  RouterContext.Provider,
  { value: router },
  createElement(ChakraProvider, null, createElement(Page))
);

test("text typed before the page loads stays in the search box", async (t) => {
  const container = window.document.createElement("div");
  // with a document in reach, React warns that a server runs no layout effects
  const warnings = t.mock.method(console, "error", () => {});
  container.innerHTML = renderToString(page);
  warnings.mock.restore();
  const input = container.querySelector("input");
  input.value = "math 1271";

  const errors = [];
  let root;
  await act(() => {
    root = hydrateRoot(container, page, {
      onRecoverableError: (error) => errors.push(error),
    });
  });

  // hydrated in place: a page rendered again would also start from empty
  assert.deepEqual(errors, []);
  assert.equal(container.querySelector("input"), input);
  assert.equal(input.value, "math 1271");
  await act(() => root.unmount());
});
