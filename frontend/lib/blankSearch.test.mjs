import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlankSearch } from "./blankSearch.mjs";

test("an empty search is blank", () => {
  assert.equal(isBlankSearch(""), true);
});

[" ", "   ", "\t", "\n", " \t\n "].forEach((text) => {
  test(`a search of only whitespace (${JSON.stringify(text)}) is blank`, () => {
    assert.equal(isBlankSearch(text), true);
  });
});

["csci", " csci ", "csci 4041", "%", "0"].forEach((text) => {
  test(`a search with other text (${JSON.stringify(
    text
  )}) is not blank`, () => {
    assert.equal(isBlankSearch(text), false);
  });
});
