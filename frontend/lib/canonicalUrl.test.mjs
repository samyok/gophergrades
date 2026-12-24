import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalUrl } from "./canonicalUrl.mjs";

test("a class, instructor and department page each get their own URL", () => {
  assert.equal(
    canonicalUrl("/class/CSCI1133"),
    "https://umn.lol/class/CSCI1133"
  );
  assert.equal(canonicalUrl("/inst/1"), "https://umn.lol/inst/1");
  assert.equal(canonicalUrl("/dept/CSCI"), "https://umn.lol/dept/CSCI");
});

test("the home page keeps the site root", () => {
  assert.equal(canonicalUrl("/"), "https://umn.lol/");
});

test("query strings and fragments are not part of the canonical URL", () => {
  assert.equal(canonicalUrl("/?q=csci"), "https://umn.lol/");
  assert.equal(
    canonicalUrl("/class/CSCI1133?static=all#top"),
    "https://umn.lol/class/CSCI1133"
  );
});
