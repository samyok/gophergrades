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
  const settleMath = search.start();
  const settleCsci = search.start();

  settleCsci(results("CSCI 1133"));
  settleMath(results("MATH 1271"));

  assert.deepEqual(shown, [results("CSCI 1133")]);
});

test("a response that arrives after the search was cancelled is dropped", () => {
  const { shown, search } = track();
  const settleMath = search.start();
  search.cancel();

  settleMath(results("MATH 1271"));

  assert.deepEqual(shown, []);
});

[
  ["an error body", { success: false, error: "Missing query (q)" }],
  ["a body without data", { success: true }],
  ["a body with partial data", { success: true, data: { classes: [] } }],
  ["the null of a request that threw", null],
].forEach(([name, body]) => {
  test(`${name} becomes a failed search instead of results`, () => {
    const { shown, search } = track();

    search.start()(body);

    assert.deepEqual(shown, [FAILED_SEARCH]);
  });
});

test("a failed older request does not replace newer results", () => {
  const { shown, search } = track();
  const settleMath = search.start();
  const settleCsci = search.start();

  settleCsci(results("CSCI 1133"));
  settleMath(null);

  assert.deepEqual(shown, [results("CSCI 1133")]);
});

test("an older request for the same query does not replace the newer one", () => {
  const { shown, search } = track();
  const settleFirst = search.start();
  const settleRepeat = search.start();

  settleRepeat(results("MATH 1271"));
  settleFirst(null);

  assert.deepEqual(shown, [results("MATH 1271")]);
});
