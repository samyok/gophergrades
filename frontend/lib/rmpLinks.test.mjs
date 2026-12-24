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

// One Rate My Professor profile is one person, so a link held by several
// instructors shows someone else's score on all but at most one of them.
test("no Rate My Professor link is shared between instructors", async () => {
  const [{ linked }] = await query(
    `SELECT COUNT(*) AS linked FROM professor WHERE RMP_link IS NOT NULL`
  );
  assert.notEqual(linked, 0);

  const shared = await query(
    `SELECT RMP_link, COUNT(*) AS instructors
     FROM professor
     WHERE RMP_link IS NOT NULL
     GROUP BY RMP_link
     HAVING COUNT(*) > 1`
  );
  assert.deepEqual(shared, []);
});
