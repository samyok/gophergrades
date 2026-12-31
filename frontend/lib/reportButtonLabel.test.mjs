import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { createElement } = require("react");
const { renderToString } = require("react-dom/server");
const { ChakraProvider } = require("@chakra-ui/react");
const {
  RouterContext,
} = require("next/dist/shared/lib/router-context.shared-runtime");
const { default: NotFound } = require("../pages/404.jsx");

const router = {
  pathname: "/404",
  query: {},
  asPath: "/nope",
  events: { on: () => {}, off: () => {} },
};

// Browser translation replaces a button's bare text node, and React then
// fails to swap the label; an element of its own survives translation.
test("the report button's label has its own element", () => {
  const html = renderToString(
    createElement(
      RouterContext.Provider,
      { value: router },
      createElement(ChakraProvider, null, createElement(NotFound))
    )
  );
  assert.match(html, /<button[^>]*><span>Report<\/span><\/button>/);
});
