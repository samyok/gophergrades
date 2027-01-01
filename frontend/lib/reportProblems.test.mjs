import assert from "node:assert/strict";
import { test } from "node:test";
import { problemsOn } from "./reportProblems.mjs";

test("a class with grades and ratings can have every problem", () => {
  assert.deepEqual(problemsOn({ grades: true, ratings: true, course: true }), [
    "grades",
    "instructor",
    "rating",
    "name",
    "course",
    "privacy",
  ]);
});

test("a class without grades or ratings has none to be wrong", () => {
  assert.deepEqual(
    problemsOn({ grades: false, ratings: false, course: true }),
    ["name", "course", "privacy"]
  );
});

test("an instructor page has no course details to be wrong", () => {
  assert.deepEqual(problemsOn({ grades: true, ratings: true }), [
    "grades",
    "instructor",
    "rating",
    "name",
    "privacy",
  ]);
});

test("an instructor without a rating has none to be wrong", () => {
  assert.deepEqual(problemsOn({ grades: true, ratings: false }), [
    "grades",
    "instructor",
    "name",
    "privacy",
  ]);
});
