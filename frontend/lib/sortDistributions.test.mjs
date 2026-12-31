import assert from "node:assert/strict";
import { test } from "node:test";
import { byAverageGPA, byHighestGPA } from "./sortDistributions.mjs";

const order = (distributions) =>
  [...distributions].sort(byAverageGPA).map((dist) => dist.title);

const dist = (title, averageGPA, mostStudentsPercent) => ({
  title,
  averageGPA,
  mostStudentsPercent,
});

test("100% is listed above 91% when the GPAs tie", () => {
  // AIR 1000: every instructor is pass/fail-only
  assert.deepEqual(
    order([
      dist("99", "NaN", "99"),
      dist("91", "NaN", "91"),
      dist("100", "NaN", "100"),
      dist("95", "NaN", "95"),
    ]),
    ["100", "99", "95", "91"]
  );
});

test("a single-digit percent is listed below a two-digit one", () => {
  assert.deepEqual(
    order([dist("9", "3.500", "9"), dist("41", "3.500", "41")]),
    ["41", "9"]
  );
});

test("a higher GPA wins over a higher percent", () => {
  assert.deepEqual(
    order([dist("low", "2.900", "100"), dist("high", "3.700", "35")]),
    ["high", "low"]
  );
});

test("pass/fail-only instructors stay ahead of graded ones", () => {
  assert.deepEqual(
    order([
      dist("graded", "4.000", "100"),
      dist("pass/fail 80", "NaN", "80"),
      dist("pass/fail 100", "NaN", "100"),
    ]),
    ["pass/fail 100", "pass/fail 80", "graded"]
  );
});

test("full ties keep their original order", () => {
  assert.deepEqual(
    order([dist("first", "3.000", "50"), dist("second", "3.000", "50")]),
    ["first", "second"]
  );
});

const highestFirst = (distributions) =>
  [...distributions].sort(byHighestGPA).map(({ title }) => title);

test("a department's classes are listed from the highest GPA down", () => {
  assert.deepEqual(
    highestFirst([
      dist("1001", "2.721"),
      dist("1103", "3.495"),
      dist("1113", "3.116"),
    ]),
    ["1103", "1113", "1001"]
  );
});

test("pass/fail-only classes follow the graded ones in their own order", () => {
  assert.deepEqual(
    highestFirst([
      dist("1115 pass/fail", "NaN", "81"),
      dist("1133", "3.495"),
      dist("2980 pass/fail", "NaN", "100"),
      dist("4041", "0.000"),
    ]),
    ["1133", "4041", "1115 pass/fail", "2980 pass/fail"]
  );
});

test("classes with the same GPA stay in course number order", () => {
  assert.deepEqual(
    highestFirst([
      dist("5980", "4.000", "100"),
      dist("8001", "4.000", "100"),
      dist("1001", "4.000", "60"),
    ]),
    ["5980", "8001", "1001"]
  );
});
