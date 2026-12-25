import assert from "node:assert/strict";
import { test } from "node:test";
import { gpaSummary, sumGrades } from "./gpa.mjs";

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

test("sums each grade across every map", () => {
  assert.deepEqual(
    sumGrades([
      { A: 3, B: 1 },
      { A: 2, S: 5 },
      { B: 4, W: 1 },
    ]),
    { A: 5, B: 5, S: 5, W: 1 }
  );
});

test("keeps grades in the order they first appear", () => {
  assert.deepEqual(
    Object.keys(
      sumGrades([
        { B: 1, A: 1 },
        { W: 1, A: 1 },
      ])
    ),
    ["B", "A", "W"]
  );
});

test("sums no maps to an empty map and leaves its inputs unchanged", () => {
  const first = { A: 1 };
  assert.deepEqual(sumGrades([]), {});
  assert.deepEqual(sumGrades([first, { A: 2 }]), { A: 3 });
  assert.deepEqual(first, { A: 1 });
});
