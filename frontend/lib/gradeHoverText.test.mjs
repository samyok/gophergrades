import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeHoverText } from "./gradeHoverText.mjs";

test("zero students reads as a plural", () => {
  assert.equal(
    gradeHoverText({ grade: "D-", gradeCount: 0, grades: { A: 200 } }),
    "0 students got a D- (0%)"
  );
});

test("one student reads as a singular", () => {
  assert.equal(
    gradeHoverText({ grade: "C+", gradeCount: 1, grades: { A: 199, "C+": 1 } }),
    "1 student got a C+ (1%)"
  );
});

test("many students read as a plural", () => {
  assert.equal(
    gradeHoverText({ grade: "B", gradeCount: 50, grades: { A: 150, B: 50 } }),
    "50 students got a B (25%)"
  );
});

test("grades that start with a vowel sound take 'an'", () => {
  assert.equal(
    gradeHoverText({
      grade: "A-",
      gradeCount: 2,
      grades: { "A-": 2, F: 1, W: 1 },
    }),
    "2 students got an A- (50%)"
  );
  assert.equal(
    gradeHoverText({
      grade: "F",
      gradeCount: 1,
      grades: { "A-": 2, F: 1, W: 1 },
    }),
    "1 student got an F (25%)"
  );
});

test("large counts get thousands separators", () => {
  assert.equal(
    gradeHoverText({
      grade: "A",
      gradeCount: 12345,
      grades: { A: 12345, B: 12345 },
    }),
    "12,345 students got an A (50%)"
  );
});

test("a few students out of thousands are under 1%, not 0%", () => {
  assert.equal(
    gradeHoverText({ grade: "F", gradeCount: 33, grades: { A: 12417, F: 33 } }),
    "33 students got an F (<1%)"
  );
});

test("percents match the chart's other labels, which total 100", () => {
  const grades = { A: 2739, B: 44, C: 21 };
  assert.equal(
    gradeHoverText({ grade: "B", gradeCount: 44, grades }),
    "44 students got a B (1%)"
  );
});
