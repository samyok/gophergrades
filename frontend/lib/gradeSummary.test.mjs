import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeSummary } from "./gradeSummary.mjs";

test("a distribution with an average is summarized by it", () => {
  assert.deepEqual(
    gradeSummary({ averageGPA: 3.922, averageGradeLetter: "A" }),
    { grade: "A", label: "A Average (3.922)" }
  );
});

test("a distribution without an average is summarized by its most common grade", () => {
  assert.deepEqual(
    gradeSummary({
      averageGPA: 0,
      mostStudents: "S",
      mostStudentsShare: "97%",
    }),
    { grade: "S", label: "Most Common: S (97%)" }
  );
});
