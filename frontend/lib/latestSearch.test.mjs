import assert from "node:assert/strict";
import { test } from "node:test";
import { createLatestSearch, FAILED_SEARCH } from "./latestSearch.js";

const results = (className) => ({
  success: true,
  data: {
    classes: [{ class_name: className }],
    professors: [],
    departments: [],
  },
});

const track = () => {
  const shown = [];
  return { shown, search: createLatestSearch((r) => shown.push(r)) };
};

test("a slow response to an older query does not replace newer results", () => {
  const { shown, search } = track();
  search.start("math");
  search.start("csci 1133");

  search.resolve("csci 1133", results("CSCI 1133"));
  search.resolve("math", results("MATH 1271"));

  assert.deepEqual(shown, [results("CSCI 1133")]);
});

test("a response that arrives after the search was cleared is dropped", () => {
  const { shown, search } = track();
  search.start("math");
  search.start("");

  search.resolve("math", results("MATH 1271"));

  assert.deepEqual(shown, []);
});

[
  ["an error body", { success: false, error: "Missing query (q)" }],
  ["a body without data", { success: true }],
  ["a body with partial data", { success: true, data: { classes: [] } }],
  ["an empty body", null],
].forEach(([name, body]) => {
  test(`${name} becomes a failed search instead of results`, () => {
    const { shown, search } = track();
    search.start("math");

    search.resolve("math", body);

    assert.deepEqual(shown, [FAILED_SEARCH]);
  });
});

test("a request that throws becomes a failed search", () => {
  const { shown, search } = track();
  search.start("math");

  search.reject("math");

  assert.deepEqual(shown, [FAILED_SEARCH]);
});

test("a failed older request does not replace newer results", () => {
  const { shown, search } = track();
  search.start("math");
  search.start("csci 1133");

  search.resolve("csci 1133", results("CSCI 1133"));
  search.reject("math");

  assert.deepEqual(shown, [results("CSCI 1133")]);
});
