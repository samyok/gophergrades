import assert from "node:assert/strict";
import { test } from "node:test";
import { barGrades } from "./barGrades.mjs";

const DARK = "#1B202B";
const RED = "#ff0d14";

test("keeps only the bar chart's grades, in the order they are drawn", () => {
  const { shownGrades } = barGrades({ W: 3, A: 40, N: 2, P: 5, S: 20, NG: 1 });
  assert.deepEqual(shownGrades, [
    ["NG", 1, DARK],
    ["S", 20, DARK],
    ["P", 5, DARK],
    ["N", 2, DARK],
    ["W", 3, DARK],
  ]);
});

test("P and NG get a bar only when someone got that grade", () => {
  const { shownGrades } = barGrades({ NG: 0, S: 0, P: 0, N: 0, W: 0, A: 9 });
  assert.deepEqual(shownGrades, [
    ["S", 0, DARK],
    ["N", 0, DARK],
    ["W", 0, DARK],
  ]);
});

test("a grade missing from the counts gets no bar", () => {
  assert.deepEqual(barGrades({ A: 9, W: 1 }).shownGrades, [["W", 1, RED]]);
  assert.deepEqual(barGrades({ A: 9 }).shownGrades, []);
});

test("the scale counts every grade, not just the bars", () => {
  assert.equal(barGrades({ A: 40, B: 10, S: 20, W: 5 }).maxValue, 40);
});

const colors = (grades) =>
  Object.fromEntries(
    barGrades(grades).shownGrades.map(([grade, , color]) => [grade, color])
  );

test("the W bar is red only above 7.5% of every student", () => {
  // 3 of 40 is exactly 7.5%
  assert.equal(colors({ A: 37, W: 3 }).W, DARK);
  assert.equal(colors({ A: 36, W: 3 }).W, RED);
  assert.equal(colors({ A: 38, W: 3 }).W, DARK);
  // the share is of all students, not of the grades that get a bar
  assert.equal(colors({ A: 90, S: 7, W: 3 }).W, DARK);
});

test("only the W bar ever turns red", () => {
  assert.deepEqual(colors({ NG: 9, S: 9, P: 9, N: 9, W: 9 }), {
    NG: DARK,
    S: DARK,
    P: DARK,
    N: DARK,
    W: RED,
  });
});

test("only the counts' own grades get a bar", () => {
  const grades = Object.assign(Object.create({ S: 4 }), { A: 9, W: 1 });
  assert.deepEqual(barGrades(grades).shownGrades, [["W", 1, RED]]);
});
