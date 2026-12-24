import assert from "node:assert/strict";
import { test } from "node:test";
import { withSearchQuery } from "./searchHistory.mjs";

const HOME = "https://umn.lol/";

const searchInAddress = (href, search) =>
  new URL(withSearchQuery(href, search), HOME).searchParams.get("q");

["csci 4061", "C++", "R&B", "C#", "100%", "A%2B"].forEach((search) => {
  test(`the address carries the search "${search}" unchanged`, () => {
    assert.equal(searchInAddress(HOME, search), search);
  });
});

test("a new search replaces the one already in the address", () => {
  assert.equal(withSearchQuery(`${HOME}?q=csci`, "math"), "/?q=math");
});

test("clearing the search removes it from the address", () => {
  assert.equal(withSearchQuery(`${HOME}?q=csci`, ""), "/");
});

test("the rest of the address is kept", () => {
  assert.equal(
    withSearchQuery(
      "https://umn.lol/class/CSCI4061?ref=ext#grades",
      "kauffman"
    ),
    "/class/CSCI4061?ref=ext&q=kauffman#grades"
  );
});
