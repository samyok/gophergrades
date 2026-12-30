import assert from "node:assert/strict";
import { test } from "node:test";
import { percentsOf, pointsOf } from "./percent.mjs";

const sum = (percents) =>
  Object.values(percents).reduce(
    (total, text) => total + parseInt(text, 10),
    0
  );

test("gives each grade a whole percent", () => {
  assert.deepEqual(percentsOf({ A: 50, B: 100, F: 10, W: 40 }), {
    A: "25%",
    B: "50%",
    F: "5%",
    W: "20%",
  });
});

test("shares that would each round up still total 100", () => {
  // BIOL 2905: 97.68%, 1.57% and 0.75% round to 98 + 2 + 1 = 101 on their own
  const percents = percentsOf({ N: 44, S: 2739, W: 21 });
  assert.deepEqual(percents, { N: "1%", S: "98%", W: "1%" });
  assert.equal(sum(percents), 100);
});

test("shares that would each round down still total 100", () => {
  // BIOL 2906: 98.38%, 1.16% and 0.46% round to 98 + 1 + 0 = 99 on their own
  const percents = percentsOf({ N: 30, S: 2550, W: 12 });
  assert.deepEqual(percents, { N: "1%", S: "98%", W: "1%" });
  assert.equal(sum(percents), 100);
});

test("shares that already total 100 are unchanged", () => {
  // BIOL 3020: 88.20%, 9.89% and 1.91%
  assert.deepEqual(percentsOf({ N: 186, S: 1659, W: 36 }), {
    N: "10%",
    S: "88%",
    W: "2%",
  });
});

test("equal shares give the left-over point to the first grade by name", () => {
  assert.deepEqual(percentsOf({ S: 1, N: 1, W: 1 }), {
    S: "33%",
    N: "34%",
    W: "33%",
  });
});

test("equal counts split a left-over point the same in any stored order", () => {
  // ARCH 5110: one point is left for N and W, which have a student each
  assert.deepEqual(percentsOf({ S: 269, W: 1, N: 1 }), {
    S: "99%",
    W: "<1%",
    N: "1%",
  });
  assert.deepEqual(percentsOf({ N: 1, W: 1, S: 269 }), {
    N: "1%",
    W: "<1%",
    S: "99%",
  });
});

test("an even split of the last point goes to the smaller count", () => {
  assert.deepEqual(percentsOf({ S: 199, N: 1 }), { S: "99%", N: "1%" });
});

test("a count of zero is 0%", () => {
  assert.deepEqual(percentsOf({ S: 200, W: 0 }), { S: "100%", W: "0%" });
  assert.deepEqual(percentsOf({ S: 0, W: 0 }), { S: "0%", W: "0%" });
});

test("a count too small to get a point is <1%, never 0%", () => {
  assert.deepEqual(percentsOf({ A: 12417, F: 33 }), { A: ">99%", F: "<1%" });
  assert.deepEqual(percentsOf({ S: 200, N: 1 }), { S: ">99%", N: "<1%" });
});

test("points are the same shares as numbers", () => {
  // BIOL 1301: S is 91.46%, and gets the point 91 + 6 + 2 leaves over
  assert.deepEqual(pointsOf({ N: 18, S: 257, W: 6 }), { N: 6, S: 92, W: 2 });
  assert.deepEqual(pointsOf({ S: 0 }), { S: 0 });
});

test("a count just short of the total is >99%, never 100%", () => {
  // INMD 7101: 450 of 452 is 99.56%
  assert.deepEqual(percentsOf({ N: 2, P: 450 }), { N: "<1%", P: ">99%" });
  assert.deepEqual(percentsOf({ S: 198, N: 2 }), { S: "99%", N: "1%" });
});
