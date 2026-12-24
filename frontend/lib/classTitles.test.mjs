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

// Search matches a title with its spaces removed, so a title holding a line
// break, a tab or any other stray whitespace can never be found.
test("every class title is trimmed and separated by single spaces", async () => {
  const rows = await query(
    `SELECT campus || ' ' || dept_abbr || ' ' || course_num AS name, class_desc
     FROM classdistribution`
  );
  assert.notEqual(rows.length, 0);

  const irregular = rows
    .filter(
      ({ class_desc: title }) => title !== title.trim().replace(/\s+/g, " ")
    )
    .map(({ name }) => name);
  assert.deepEqual(irregular, []);
});
