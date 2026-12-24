import assert from "node:assert/strict";
import { test } from "node:test";
import { gpaSummary } from "./gpa.mjs";

test("weights each grade by its student count", () => {
  assert.deepEqual(gpaSummary({ A: 3, B: 1 }), {
    averageGPA: "3.750",
    averageGradeLetter: "A-",
    hasLetterGrades: true,
  });
});

test("ignores grades that carry no GPA", () => {
  assert.deepEqual(
    gpaSummary({ A: 3, B: 1, S: 50, N: 5, P: 7, W: 9 }),
    gpaSummary({ A: 3, B: 1 })
  );
});

test("a tie between two letters goes to the higher one", () => {
  assert.deepEqual(gpaSummary({ B: 1, C: 1 }), {
    averageGPA: "2.500",
    averageGradeLetter: "B-",
    hasLetterGrades: true,
  });
});

test("an all-F class averages 0.000", () => {
  assert.deepEqual(gpaSummary({ F: 4 }), {
    averageGPA: "0.000",
    averageGradeLetter: "F",
    hasLetterGrades: true,
  });
});

test("no letter grades gives NaN", () => {
  [{ S: 10, N: 2 }, {}, null, undefined].forEach((grades) => {
    const { averageGPA, hasLetterGrades } = gpaSummary(grades);
    assert.equal(averageGPA, "NaN");
    assert.equal(hasLetterGrades, false);
  });
});
