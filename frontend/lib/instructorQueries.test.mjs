import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import {
  EVERY_INSTRUCTOR_SQL,
  INSTRUCTOR_INFO_SQL,
} from "./instructorQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql, params = {}) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const instructorIds = async (sql) => (await query(sql)).map(({ id }) => id);

const TWIN_CITIES_INSTRUCTOR_IDS = `
  SELECT d.professor_id
  FROM distribution d, classdistribution c
  WHERE d.class_id = c.id AND c.campus = 'UMNTC'`;

let twinCities;
let otherCampusesOnly;

before(async () => {
  twinCities = await instructorIds(
    `SELECT id FROM professor WHERE id IN (${TWIN_CITIES_INSTRUCTOR_IDS})`
  );
  otherCampusesOnly = await instructorIds(
    `SELECT id FROM professor WHERE id NOT IN (${TWIN_CITIES_INSTRUCTOR_IDS})`
  );
  assert.notEqual(twinCities.length, 0);
  assert.notEqual(otherCampusesOnly.length, 0);
});

test("an instructor with Twin Cities classes is found", async () => {
  const [id] = twinCities;

  const rows = await query(INSTRUCTOR_INFO_SQL, { $instructor_id: id });

  assert.deepEqual(
    rows.map((row) => row.id),
    [id]
  );
});

test("an instructor who only taught at other campuses is not found", async () => {
  const [id] = otherCampusesOnly;

  const rows = await query(INSTRUCTOR_INFO_SQL, { $instructor_id: id });

  assert.deepEqual(rows, []);
});

test("only instructors with Twin Cities classes are listed", async () => {
  const listed = await instructorIds(EVERY_INSTRUCTOR_SQL);

  assert.deepEqual(
    listed.sort((a, b) => a - b),
    twinCities.sort((a, b) => a - b)
  );
});

test("no instructor is stored twice under spellings that differ by letter case", async () => {
  const rows = await query(`
    SELECT GROUP_CONCAT(name, ' / ') AS spellings
    FROM professor
    GROUP BY LOWER(name)
    HAVING COUNT(*) > 1`);

  assert.deepEqual(rows, []);
});
