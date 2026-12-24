import assert from "node:assert/strict";
import { test } from "node:test";
import { getSearchPattern } from "./searchPattern.js";

[
  ["CSCI 1113", "%CSCI1113%"],
  ["C++", "%C++%"],
  ["1%", "%1\\%%"],
  ["%", "%\\%%"],
  ["a_b", "%a\\_b%"],
  ["a\\b", "%a\\\\b%"],
].forEach(([search, pattern]) => {
  test(`"${search}" is matched literally`, () => {
    assert.equal(getSearchPattern(search), pattern);
  });
});
