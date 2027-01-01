import assert from "node:assert/strict";
import { test } from "node:test";
import {
  percentileNotes,
  rankScores,
  srtPercentiles,
} from "./srtPercentiles.mjs";

const rated = (RECC, responses = 10) => ({
  RECC,
  RESPONSES: { RECC: responses },
});
const classes = [rated(3), rated(4), rated(4), rated(5), rated(6)];
const ranked = rankScores(classes, ["RECC"]);

test("a percentile is the share of the other classes that score lower", () => {
  assert.deepEqual(
    classes.map((ratings) => srtPercentiles(ratings, ranked).RECC),
    [0, 25, 25, 75, 100]
  );
});

test("a percentile is rounded down", () => {
  const thirds = rankScores([rated(1), rated(2), rated(3), rated(4)], ["RECC"]);
  assert.deepEqual(srtPercentiles(rated(3), thirds), { RECC: 66 });
});

test("a rating from fewer than 5 responses is not ranked or ranked against", () => {
  const thin = rated(1, 4);
  const withThin = rankScores([...classes, thin], ["RECC"]);
  assert.deepEqual(withThin, ranked);
  assert.deepEqual(srtPercentiles(thin, withThin), {});
  assert.deepEqual(srtPercentiles(rated(1, 5), ranked), { RECC: 0 });
});

test("a rating's own response count decides, not the class's total", () => {
  const ratings = {
    RECC: 5,
    EFFORT: 5,
    RESP: 9,
    RESPONSES: { RECC: 5, EFFORT: 5 },
  };
  const scores = rankScores(
    [ratings, { ...ratings, RECC: 4, EFFORT: 4 }],
    ["RECC", "EFFORT"]
  );
  assert.deepEqual(
    srtPercentiles({ ...ratings, RESPONSES: { RECC: 4, EFFORT: 5 } }, scores),
    { EFFORT: 100 }
  );
});

test("a rating that was never collected is not ranked", () => {
  assert.deepEqual(srtPercentiles(rated(0, 0), ranked), {});
  assert.deepEqual(srtPercentiles({ RESP: 10 }, ranked), {});
});

test("a note is keyed by its card and only ranked ratings get one", () => {
  assert.deepEqual(percentileNotes({ RECC: 88, ACC_SUP: 2 }), {
    Recommend: "Above 88% of classes",
    Activities: "Above 2% of classes",
  });
});

test("a note for the lowest percentiles does not read as above 0% or 1%", () => {
  assert.deepEqual(percentileNotes({ RECC: 0, EFFORT: 1, DEEP_UND: 2 }), {
    Recommend: "Bottom 1% of classes",
    Effort: "Bottom 2% of classes",
    Understanding: "Above 2% of classes",
  });
});
