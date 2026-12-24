import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import {
  DEPARTMENT_INFO_SQL,
  EVERY_DEPARTMENT_SQL,
} from "./departmentQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql, params = {}) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const departmentCodes = async (sql, params) =>
  (await query(sql, params)).map((row) => row.dept_abbr);

const TWIN_CITIES_CLASS_DEPARTMENTS = `
  SELECT dept_abbr FROM classdistribution WHERE campus = 'UMNTC'`;

let withClasses;
let withoutClasses;

before(async () => {
  withClasses = await departmentCodes(
    `SELECT dept_abbr FROM departmentdistribution
     WHERE campus = 'UMNTC' AND dept_abbr IN (${TWIN_CITIES_CLASS_DEPARTMENTS})`
  );
  withoutClasses = await departmentCodes(
    `SELECT dept_abbr FROM departmentdistribution
     WHERE campus = 'UMNTC' AND dept_abbr NOT IN (${TWIN_CITIES_CLASS_DEPARTMENTS})`
  );
  assert.notEqual(withClasses.length, 0);
  assert.notEqual(withoutClasses.length, 0);
});

test("a department with classes is found", async () => {
  const [code] = withClasses;

  assert.deepEqual(
    await departmentCodes(DEPARTMENT_INFO_SQL, { $dept_code: code }),
    [code]
  );
});

test("a department without classes is not found", async () => {
  const [code] = withoutClasses;

  assert.deepEqual(
    await departmentCodes(DEPARTMENT_INFO_SQL, { $dept_code: code }),
    []
  );
});

test("only departments with classes are listed", async () => {
  const listed = await departmentCodes(EVERY_DEPARTMENT_SQL);

  assert.deepEqual(listed.sort(), withClasses.sort());
});
