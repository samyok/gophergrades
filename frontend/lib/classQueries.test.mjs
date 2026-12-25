import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { CLASS_CODE_MATCHES_SQL, toClassCode } from "./classQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const classCodesMatching = (classCode) =>
  new Promise((resolve, reject) => {
    db.all(
      `SELECT dept_abbr || course_num AS class_code
       FROM classdistribution
       WHERE campus = 'UMNTC' AND ${CLASS_CODE_MATCHES_SQL}`,
      { $class_code: toClassCode(classCode) },
      (err, rows) =>
        err ? reject(err) : resolve(rows.map((row) => row.class_code))
    );
  });

["CSCI1133", "csci1133", "CsCi1133", "csci 1133", "phys1302w"].forEach(
  (classCode) => {
    test(`${classCode} finds its class`, async () => {
      assert.deepEqual(await classCodesMatching(classCode), [
        classCode.replace(" ", "").toUpperCase(),
      ]);
    });
  }
);

test("an unknown class code finds nothing", async () => {
  assert.deepEqual(await classCodesMatching("nope1"), []);
});
