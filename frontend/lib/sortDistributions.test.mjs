import assert from "node:assert/strict";
import { test } from "node:test";
import { byAverageGPA } from "./sortDistributions.mjs";

const order = (distributions) =>
  [...distributions].sort(byAverageGPA).map((dist) => dist.title);

const dist = (title, averageGPA, mostStudentsPercent) => ({
  title,
  averageGPA,
  mostStudentsShare: Number(mostStudentsPercent),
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

test("shares are compared to the nearest percent, not as the chart shows them", () => {
  // LASK 1102: the chart shows 79% for both 43 of 54 (79.63%) and 50 of 63
  // (79.37%), and the first still ranks as 80
  assert.deepEqual(
    order([
      { title: "50 of 63", averageGPA: "NaN", mostStudentsShare: 5000 / 63 },
      { title: "43 of 54", averageGPA: "NaN", mostStudentsShare: 4300 / 54 },
    ]),
    ["43 of 54", "50 of 63"]
  );
  // AHS 2400: two shares that both round to 96 keep the order they came in
  assert.deepEqual(
    order([
      { title: "first", averageGPA: "3.9", mostStudentsShare: 95.6 },
      { title: "second", averageGPA: "3.9", mostStudentsShare: 96.4 },
    ]),
    ["first", "second"]
  );
});
