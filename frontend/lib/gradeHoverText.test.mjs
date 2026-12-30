import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeHoverText } from "./gradeHoverText.mjs";

test("zero students reads as a plural", () => {
  assert.equal(
    gradeHoverText({ grade: "D-", gradeCount: 0, totalStudents: 200 }),
    "0 students got a D- (0%)"
  );
});

test("one student reads as a singular", () => {
  assert.equal(
    gradeHoverText({ grade: "C+", gradeCount: 1, totalStudents: 200 }),
    "1 student got a C+ (1%)"
  );
});

test("many students read as a plural", () => {
  assert.equal(
    gradeHoverText({ grade: "B", gradeCount: 50, totalStudents: 200 }),
    "50 students got a B (25%)"
  );
});

test("grades that start with a vowel sound take 'an'", () => {
  assert.equal(
    gradeHoverText({ grade: "A-", gradeCount: 2, totalStudents: 4 }),
    "2 students got an A- (50%)"
  );
  assert.equal(
    gradeHoverText({ grade: "F", gradeCount: 1, totalStudents: 4 }),
    "1 student got an F (25%)"
  );
});

test("large counts get thousands separators", () => {
  assert.equal(
    gradeHoverText({ grade: "A", gradeCount: 12345, totalStudents: 24690 }),
    "12,345 students got an A (50%)"
  );
});

test("a few students out of thousands are under 1%, not 0%", () => {
  assert.equal(
    gradeHoverText({ grade: "F", gradeCount: 33, totalStudents: 12450 }),
    "33 students got an F (<1%)"
  );
});
