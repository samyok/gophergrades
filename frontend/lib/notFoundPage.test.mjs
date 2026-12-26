import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

// With an app/ directory Next serves the App Router's built-in
// "404 | This page could not be found." for every missing URL,
// so pages/404.jsx is never rendered.
test("no App Router directory overrides pages/404.jsx", () => {
  assert.equal(existsSync(new URL("../app", import.meta.url)), false);
  assert.equal(existsSync(new URL("../src/app", import.meta.url)), false);
  assert.equal(existsSync(new URL("../pages/404.jsx", import.meta.url)), true);
});
