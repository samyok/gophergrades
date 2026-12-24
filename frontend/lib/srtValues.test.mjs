import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql) =>
  new Promise((resolve, reject) => {
    db.all(sql, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const isValidJSON = (text) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

test("every class's student ratings are valid JSON", async () => {
  const rows = await query(
    `SELECT dept_abbr || ' ' || course_num AS name, srt_vals
     FROM classdistribution
     WHERE srt_vals IS NOT NULL`
  );
  assert.notEqual(rows.length, 0);

  const unreadable = rows
    .filter(({ srt_vals: srtVals }) => !isValidJSON(srtVals))
    .map(({ name }) => name);
  assert.deepEqual(unreadable, []);
});
