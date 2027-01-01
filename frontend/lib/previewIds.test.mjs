import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { CLASS_HAS_GRADES_SQL } from "./classQueries.mjs";
import { isClassCode, isDeptCode } from "./previewIds.mjs";
import { EVERY_DEPARTMENT_SQL } from "./departmentQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql) =>
  new Promise((resolve, reject) => {
    db.all(sql, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const TRAVERSALS = [
  "../image/class/CSCI1133",
  "..%2Fimage%2Fclass%2FCSCI1133",
  "CSCI1133/..",
  "CSCI1133?x=1",
  "CSCI1133#x",
  "",
  undefined,
];

// A class without grades has no preview image, so its page links none.
test("every class code the class pages link is accepted", async () => {
  const rows = await query(
    `SELECT dept_abbr || course_num AS code FROM classdistribution
     WHERE campus = 'UMNTC' AND ${CLASS_HAS_GRADES_SQL}`
  );
  assert.ok(rows.length > 0);
  rows.forEach(({ code }) => assert.equal(isClassCode(code), true, code));
});

test("every department code the department pages link is accepted", async () => {
  const rows = await query(EVERY_DEPARTMENT_SQL);
  assert.ok(rows.length > 0);
  rows.forEach(({ dept_abbr: code }) =>
    assert.equal(isDeptCode(code), true, code)
  );
});

test("other spellings of a class code are rejected", () => {
  ["csci1133", "CSCI 1133", " CSCI1133", "CSCI1133 ", "CSCI%201133"].forEach(
    (value) => assert.equal(isClassCode(value), false, value)
  );
});

test("other spellings of a department code are rejected", () => {
  ["csci", "CSCI ", " CSCI", "CS CI"].forEach((value) =>
    assert.equal(isDeptCode(value), false, value)
  );
});

test("paths, queries and empty values are rejected", () => {
  TRAVERSALS.forEach((value) => {
    assert.equal(isClassCode(value), false, `${value}`);
    assert.equal(isDeptCode(value), false, `${value}`);
  });
});
