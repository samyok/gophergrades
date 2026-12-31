import assert from "node:assert/strict";
import { test } from "node:test";
// eslint-disable-next-line import/no-extraneous-dependencies
import { Window } from "happy-dom";
import require from "./requireComponent.mjs";
import { showTabTitle } from "./tabTitle.mjs";

// A page to render into, in place before React and Chakra load: they look
// for the browser's globals (document, HTMLElement, SVGElement, ...).
const window = new Window();
Object.getOwnPropertyNames(window)
  .filter((name) => !(name in globalThis))
  .forEach((name) => {
    globalThis[name] = window[name];
  });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { act, createElement } = require("react");
const { createRoot } = require("react-dom/client");
const { ChakraProvider } = require("@chakra-ui/react");
const {
  default: SearchResults,
} = require("../components/Search/SearchResults.jsx");

const { document } = window;

// A browser translating the page reads an element's text and, when the
// translation arrives, writes it into that same element. These tests have the
// translation arrive after the next search is already shown.

test("a late translation of an earlier search leaves the search heading alone", async () => {
  const root = createRoot(
    document.body.appendChild(document.createElement("div"))
  );
  const showSearch = (search) =>
    act(() =>
      root.render(
        createElement(
          ChakraProvider,
          null,
          createElement(SearchResults, {
            search,
            searchResults: null,
            onRetry: () => {},
            pageShown: [false, () => {}],
          })
        )
      )
    );

  await showSearch("csci 404");
  const read = document.querySelector("h1");
  assert.equal(read.textContent, "Search Results for “csci 404”");
  await showSearch("csci 4041");
  read.textContent = "Resultados de búsqueda para “csci 404”";

  assert.deepEqual(
    [...document.querySelectorAll("h1")].map((heading) => heading.textContent),
    ["Search Results for “csci 4041”"]
  );
  await act(() => root.unmount());
});

test("a late translation of an earlier title leaves the tab title alone", () => {
  showTabTitle(document, "csci 404 - Search | Gopher Grades");
  const read = document.querySelector("title");
  showTabTitle(document, "csci 4041 - Search | Gopher Grades");
  read.textContent = "csci 404 - Buscar | Calificaciones de Gopher";

  assert.equal(document.title, "csci 4041 - Search | Gopher Grades");
  assert.equal(document.querySelectorAll("title").length, 1);
});
