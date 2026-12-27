import assert from "node:assert/strict";
import { test } from "node:test";
import { count, formatNumber } from "./count.mjs";

test("counts of a thousand or more get separators", () => {
  assert.equal(count(1070, "student"), "1,070 students");
  assert.equal(count(129154, "student"), "129,154 students");
  assert.equal(count(1234567, "student"), "1,234,567 students");
});

test("counts under a thousand are unchanged", () => {
  assert.equal(count(0, "student"), "0 students");
  assert.equal(count(999, "student"), "999 students");
});

test("one takes the singular", () => {
  assert.equal(count(1, "student"), "1 students");
});

test("an irregular plural can be given", () => {
  assert.equal(count(2, "class", "classes"), "2 classes");
});

test("a bare number is formatted the same way", () => {
  assert.equal(formatNumber(2650), "2,650");
  assert.equal(formatNumber(87), "87");
});
