import assert from "node:assert/strict";
import { test } from "node:test";
import { gpaSummary } from "./gpa.mjs";
import { gradePills, gradeSummary, hasAverage } from "./gradeSummary.mjs";

test("a distribution with an average is summarized by it", () => {
  assert.deepEqual(
    gradeSummary({
      averageGPA: "3.922",
      averageGradeLetter: "A",
      hasLetterGrades: true,
    }),
    { grade: "A", label: "A Average (3.922)" }
  );
});

test("a distribution without an average is summarized by its most common grade", () => {
  assert.deepEqual(
    gradeSummary({
      averageGPA: "NaN",
      hasLetterGrades: false,
      mostStudents: "S",
      mostStudentsShare: "97%",
    }),
    { grade: "S", label: "Most Common: S (97%)" }
  );
});

test("a distribution whose only letter grade is F has an average", () => {
  const dist = { ...gpaSummary({ F: 1, P: 9 }), mostStudents: "P" };
  assert.equal(hasAverage(dist), true);
  assert.equal(gradeSummary(dist).label, "F Average (0.000)");
});

test("a distribution without letter grades has no average", () => {
  assert.equal(hasAverage(gpaSummary({ S: 9, N: 1 })), false);
});

test("a mostly pass/fail distribution has an average pill and a most common pill", () => {
  assert.deepEqual(
    gradePills({
      averageGPA: "4.000",
      averageGradeLetter: "A",
      hasLetterGrades: true,
      mostStudents: "P",
      mostStudentsShare: "94%",
    }),
    ["A Average (4.000)", "Most Common: P (94%)"]
  );
});

test("a distribution without an average has only the most common pill", () => {
  assert.deepEqual(
    gradePills({
      averageGPA: "NaN",
      hasLetterGrades: false,
      mostStudents: "S",
      mostStudentsShare: "98%",
    }),
    ["Most Common: S (98%)"]
  );
});

test("a distribution without grades has no pills", () => {
  assert.deepEqual(
    gradePills({
      averageGPA: "NaN",
      hasLetterGrades: false,
      mostStudents: "",
      mostStudentsShare: "0%",
    }),
    []
  );
});
