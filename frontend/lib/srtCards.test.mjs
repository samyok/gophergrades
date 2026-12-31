import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { srtCards } from "./srtCards.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql) =>
  new Promise((resolve, reject) => {
    db.all(sql, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const ratings = {
  DEEP_UND: 5.573,
  STIM_INT: 5.41,
  TECH_EFF: 5.5625,
  ACC_SUP: 5.493,
  EFFORT: 4.2,
  GRAD_STAND: 5.657,
  RECC: 5.564,
  RESP: 2243,
};
ratings.RESPONSES = Object.fromEntries(
  Object.keys(ratings).map((score) => [score, ratings.RESP])
);

test("a fully rated class gets its five cards in order", () => {
  assert.deepEqual(srtCards(ratings), [
    {
      source: "Recommend",
      tooltip: "I would recommend this class to a friend. (2,243 responses)",
      val: "5.56",
    },
    {
      source: "Effort",
      tooltip: "Effort needed to succeed is reasonable. (2,243 responses)",
      val: "4.20",
    },
    {
      source: "Understanding",
      tooltip: "Deeper understanding of the subject matter. (2,243 responses)",
      val: "5.57",
    },
    {
      source: "Interesting",
      tooltip:
        "Interest in the subject matter was stimulated. (2,243 responses)",
      val: "5.41",
    },
    {
      source: "Activities",
      tooltip: "Activities supported learning. (2,243 responses)",
      val: "5.49",
    },
  ]);
});

const sources = (responses) =>
  srtCards({
    ...ratings,
    RESPONSES: { ...ratings.RESPONSES, ...responses },
  }).map((card) => card.source);

test("a rating needs five responses of its own to get a card", () => {
  assert.deepEqual(sources({ EFFORT: 4, STIM_INT: 5 }), [
    "Recommend",
    "Understanding",
    "Interesting",
    "Activities",
  ]);
});

test("the tooltip counts the responses behind its own rating", () => {
  const [recommend, effort] = srtCards({
    ...ratings,
    RESPONSES: { ...ratings.RESPONSES, EFFORT: 1900 },
  });
  assert.match(recommend.tooltip, /\(2,243 responses\)$/);
  assert.match(effort.tooltip, /\(1,900 responses\)$/);
});

test("every class's rating cards each carry a score", async () => {
  const rows = await query(
    `SELECT dept_abbr || course_num AS name, srt_vals
     FROM classdistribution
     WHERE srt_vals IS NOT NULL`
  );
  assert.notEqual(rows.length, 0);

  const broken = rows
    .filter(({ srt_vals: srtVals }) =>
      srtCards(JSON.parse(srtVals) ?? {}).some((card) => !card?.val)
    )
    .map(({ name }) => name);
  assert.deepEqual(broken, []);
});
