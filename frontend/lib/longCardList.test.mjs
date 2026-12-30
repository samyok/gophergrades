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
const { ChakraProvider } = require("@chakra-ui/react");
const {
  RouterContext,
} = require("next/dist/shared/lib/router-context.shared-runtime");
const { default: ShowMore } = require("../components/ShowMore.jsx");
const {
  distributionsToCards,
} = require("../components/distributionsToCards.jsx");

const renderList = (length, terms = []) => {
  const distributions = Array.from({ length }, (_, i) => ({
    id: i + 1,
    title: `TEST ${i + 1}`,
    href: `/class/TEST${i + 1}`,
    students: 10,
    grades: { A: 6, B: 4 },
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
          distributionsToCards(distributions, false, "NONE")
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
