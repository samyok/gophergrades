import assert from "node:assert/strict";
import { test } from "node:test";
import { barGrades } from "./barGrades.mjs";

test("keeps only the bar chart's grades, in the order they are drawn", () => {
  const { shownGrades } = barGrades({ W: 3, A: 40, N: 2, P: 5, S: 20, NG: 1 });
  assert.deepEqual(shownGrades, [
    ["NG", 1],
    ["S", 20],
    ["P", 5],
    ["N", 2],
    ["W", 3],
  ]);
});

test("P and NG get a bar only when someone got that grade", () => {
  const { shownGrades } = barGrades({ NG: 0, S: 0, P: 0, N: 0, W: 0, A: 9 });
  assert.deepEqual(shownGrades, [
    ["S", 0],
    ["N", 0],
    ["W", 0],
  ]);
});

test("a grade missing from the counts gets no bar", () => {
  assert.deepEqual(barGrades({ A: 9, W: 1 }).shownGrades, [["W", 1]]);
  assert.deepEqual(barGrades({ A: 9 }).shownGrades, []);
});

test("the scale and the total count every grade, not just the bars", () => {
  const { maxValue, totalStudents } = barGrades({ A: 40, B: 10, S: 20, W: 5 });
  assert.equal(maxValue, 40);
  assert.equal(totalStudents, 75);
});

test("only the counts' own grades get a bar", () => {
  const grades = Object.assign(Object.create({ S: 4 }), { A: 9, W: 1 });
  assert.deepEqual(barGrades(grades).shownGrades, [["W", 1]]);
});
