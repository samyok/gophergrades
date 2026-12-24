import assert from "node:assert/strict";
import { test } from "node:test";
import { searchStatusMessage } from "./searchStatus.mjs";

const results = (departments, classes, professors) => ({
  success: true,
  data: {
    departments: Array(departments).fill({}),
    classes: Array(classes).fill({}),
    professors: Array(professors).fill({}),
  },
});

test("a search still running says it is loading", () => {
  assert.equal(searchStatusMessage(null), "Loading results");
});

test("a search with no matches says so", () => {
  assert.equal(searchStatusMessage(results(0, 0, 0)), "No results found.");
});

test("a single match is counted in the singular", () => {
  assert.equal(searchStatusMessage(results(0, 1, 0)), "Showing 1 result.");
});

test("departments, classes and instructors are counted together", () => {
  assert.equal(searchStatusMessage(results(1, 10, 3)), "Showing 14 results.");
});

test("a failed search is left to its error alert", () => {
  assert.equal(searchStatusMessage({ success: false }), "");
});
