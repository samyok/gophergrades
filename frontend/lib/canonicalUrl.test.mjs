import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalUrl } from "./canonicalUrl.mjs";

test("a page gets its own umn.lol URL", () => {
  assert.equal(canonicalUrl("/privacy"), "https://umn.lol/privacy");
  assert.equal(canonicalUrl("/"), "https://umn.lol/");
});

test("query strings and fragments are not part of the canonical URL", () => {
  assert.equal(canonicalUrl("/?q=csci"), "https://umn.lol/");
  assert.equal(
    canonicalUrl("/privacy?utm_source=x#top"),
    "https://umn.lol/privacy"
  );
});
