import assert from "node:assert/strict";
import { test } from "node:test";
import { chartLabel } from "./chartLabel.mjs";

const grades = { A: 50, "A-": 20, B: 12345, F: 1, S: 30, W: 4 };

test("names every shown grade with its count and percent, in order", () => {
  assert.equal(
    chartLabel({
      title: "Students by letter grade",
      grades: { A: 50, B: 100, F: 10, W: 40 },
      shown: ["A", "B", "F"],
    }),
    "Students by letter grade: A 50 (25%), B 100 (50%), F 10 (5%)"
  );
});

test("percentages are of every student, not only the shown grades", () => {
  assert.equal(
    chartLabel({
      title: "Students by other grade",
      grades: { A: 150, S: 30, W: 20 },
      shown: ["S", "W"],
    }),
    "Students by other grade: S 30 (15%), W 20 (10%)"
  );
});

test("grades nobody got are left out", () => {
  assert.equal(
    chartLabel({
      title: "Students by letter grade",
      grades,
      shown: ["A", "D", "F"],
    }),
    "Students by letter grade: A 50 (1%), F 1 (<1%)"
  );
});

test("a chart whose grades nobody got says so", () => {
  assert.equal(
    chartLabel({
      title: "Students by other grade",
      grades: { A: 5, W: 0 },
      shown: ["W"],
    }),
    "Students by other grade: none"
  );
});

test("large counts get thousands separators", () => {
  assert.equal(
    chartLabel({ title: "Students by letter grade", grades, shown: ["B"] }),
    "Students by letter grade: B 12,345 (99%)"
  );
});

test("percentages of every grade total 100", () => {
  assert.equal(
    chartLabel({
      title: "Students by other grade",
      grades: { N: 44, S: 2739, W: 21 },
      shown: ["S", "N", "W"],
    }),
    "Students by other grade: S 2,739 (98%), N 44 (1%), W 21 (1%)"
  );
});
