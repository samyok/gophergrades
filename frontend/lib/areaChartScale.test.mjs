import assert from "node:assert/strict";
import { test } from "node:test";
import { areaChartScale } from "./areaChartScale.mjs";

const width = 330;
const height = 40;
const scaleFor = (grades) => areaChartScale({ grades, width, height });

test("the most common letter grade reaches the top of the chart", () => {
  const { countY } = scaleFor({ A: 70, B: 35, F: 0 });
  assert.equal(countY(70), 0);
  assert.equal(countY(35), height / 2);
  assert.equal(countY(0), height);
});

test("grades drawn in the bar chart do not flatten the curve", () => {
  const { countY } = scaleFor({ A: 70, B: 35, S: 339, W: 500, N: 90 });
  assert.equal(countY(70), 0);
});

test("grade points run evenly from F to A", () => {
  const { letterGrades, gradeX } = scaleFor({ A: 1 });
  assert.equal(letterGrades.length, 11);
  assert.equal(gradeX("F"), 0);
  assert.equal(gradeX("D"), width / 10);
  assert.equal(gradeX("A"), width);
});

test("A+ gets a point only when someone earned one", () => {
  assert.equal(scaleFor({ A: 1, "A+": 0 }).letterGrades.includes("A+"), false);
  const { letterGrades, gradeX } = scaleFor({ A: 1, "A+": 1 });
  assert.equal(letterGrades.length, 12);
  assert.equal(gradeX("A+"), width);
});

test("D- gets a point only when someone earned one", () => {
  const grades = { A: 5, D: 3, F: 2 };
  assert.deepEqual(scaleFor(grades).letterGrades.slice(0, 3), ["F", "D", "D+"]);
  assert.equal(
    scaleFor({ ...grades, "D-": 0 }).letterGrades.includes("D-"),
    false
  );
  const { letterGrades, gradeX } = scaleFor({ ...grades, "D-": 1 });
  assert.deepEqual(letterGrades.slice(0, 3), ["F", "D-", "D"]);
  assert.equal(gradeX("D-"), width / 11);
});

test("a grade's own GPA sits on that grade's point", () => {
  const { gpaX, gradeX } = scaleFor({ A: 1, "A+": 1, "D-": 1 });
  [
    ["F", 0],
    ["D-", 0.667],
    ["C", 2],
    ["B", 3],
    ["A", 4],
    ["A+", 4.333],
  ].forEach(([grade, gpa]) => assert.equal(gpaX(gpa), gradeX(grade)));
});

test("a GPA between two grades sits between their points", () => {
  const { gpaX, gradeX } = scaleFor({ A: 1 });
  assert.equal(gpaX(3.5), (gradeX("B+") + gradeX("A-")) / 2);
  assert.equal(gpaX(0.5), gradeX("D") / 2);
});

test("hovering picks the grade whose point is closest", () => {
  const { gradeAtX, gradeX } = scaleFor({ A: 1 });
  const slot = width / 10;
  assert.equal(gradeAtX(0), "F");
  assert.equal(gradeAtX(slot), "D");
  assert.equal(gradeAtX(width), "A");
  assert.equal(gradeAtX(gradeX("B") - slot * 0.4), "B");
  assert.equal(gradeAtX(gradeX("B") + slot * 0.4), "B");
  assert.equal(gradeAtX(gradeX("B") + slot * 0.6), "B+");
});
