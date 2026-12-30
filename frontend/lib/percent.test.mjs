import assert from "node:assert/strict";
import { test } from "node:test";
import { percentOf } from "./percent.mjs";

test("rounds to a whole percent", () => {
  assert.equal(percentOf(50, 200), "25%");
  assert.equal(percentOf(1, 200), "1%");
  assert.equal(percentOf(2, 3), "67%");
});

test("a count of zero is 0%", () => {
  assert.equal(percentOf(0, 200), "0%");
});

test("a count too small to round to 1% is <1%, never 0%", () => {
  assert.equal(percentOf(33, 12450), "<1%");
  assert.equal(percentOf(1, 201), "<1%");
});

test("the whole total is 100%", () => {
  assert.equal(percentOf(200, 200), "100%");
});

test("a count just short of the total is >99%, never 100%", () => {
  assert.equal(percentOf(450, 452), ">99%");
  assert.equal(percentOf(200, 201), ">99%");
  assert.equal(percentOf(197, 200), "99%");
});
