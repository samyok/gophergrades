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

const sources = (values) => srtCards(values).map((card) => card.source);

test("a rating of 0 gets no card and leaves nothing behind", () => {
  assert.deepEqual(sources({ ...ratings, EFFORT: 0 }), [
    "Recommend",
    "Understanding",
    "Interesting",
    "Activities",
  ]);
});

test("the tooltip counts a single response in the singular", () => {
  assert.equal(
    srtCards({ ...ratings, RESP: 1 })[0].tooltip,
    "I would recommend this class to a friend. (1 response)"
  );
});

test("a missing rating gets no card", () => {
  assert.deepEqual(sources({ ...ratings, EFFORT: null, RECC: undefined }), [
    "Understanding",
    "Interesting",
    "Activities",
  ]);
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
