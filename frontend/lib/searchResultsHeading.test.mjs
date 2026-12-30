import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
// eslint-disable-next-line import/no-extraneous-dependencies
const ts = require("typescript");

// The components are JSX without file extensions, which Node cannot load.
const loadScript = Module._extensions[".js"];
const compile = (module, filename) => {
  if (filename.includes("node_modules")) {
    loadScript(module, filename);
    return;
  }
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      allowJs: true,
    },
  });
  module._compile(outputText, filename);
};
[".js", ".jsx", ".mjs"].forEach((extension) => {
  Module._extensions[extension] = compile;
});

const { createElement } = require("react");
const { renderToString } = require("react-dom/server");
const { ChakraProvider, Heading } = require("@chakra-ui/react");
const {
  default: SearchResults,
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
