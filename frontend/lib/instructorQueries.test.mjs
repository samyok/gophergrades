import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import {
  EVERY_INSTRUCTOR_SQL,
  INSTRUCTOR_CLASS_CARDS_SQL,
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

// A name that fits two fuller names of its classes stays apart: which of them
// it belongs to is not known.
test("no instructor is apart from the one fuller name that shares a class with it", async () => {
  const rows = await query(`
    SELECT DISTINCT short.name, fuller.name AS fuller_name
    FROM distribution d
    JOIN distribution other ON other.class_id = d.class_id
    JOIN professor short ON short.id = d.professor_id
    JOIN professor fuller ON fuller.id = other.professor_id
    WHERE LENGTH(fuller.name) > LENGTH(short.name)
    ORDER BY short.name, fuller.name`);
  const words = (name) => name.toLowerCase().split(/\s+/);
  const isWithoutMiddleNames = (name, fullerName) => {
    const [short, full] = [words(name), words(fullerName)];
    let next = 0;
    return (
      short.length > 1 &&
      short.length < full.length &&
      short[0] === full[0] &&
      short.at(-1) === full.at(-1) &&
      short.every((word) => {
        next = full.indexOf(word, next) + 1;
        return next > 0;
      })
    );
  };

  const fullerNames = new Map();
  rows
    .filter((row) => isWithoutMiddleNames(row.name, row.fuller_name))
    .forEach((row) => {
      fullerNames.set(row.name, [
        ...(fullerNames.get(row.name) ?? []),
        row.fuller_name,
      ]);
    });
  const split = [...fullerNames]
    .filter(([, fuller]) => fuller.length === 1)
    .map(([name, [fullerName]]) => `${name} / ${fullerName}`);

  assert.deepEqual(split, []);
});

const CLASS_CARD_COLUMNS = [
  "id",
  "dept_abbr",
  "course_num",
  "class_desc",
  "students",
  "term",
  "grades",
];

test("class cards carry only the columns the instructor page reads", async () => {
  const [id] = twinCities;

  const [card] = await query(INSTRUCTOR_CLASS_CARDS_SQL, {
    $instructor_id: id,
  });

  assert.deepEqual(Object.keys(card), CLASS_CARD_COLUMNS);
});

test("class cards list every Twin Cities term of each instructor in the order /api/prof returns them", async () => {
  // The query behind /api/prof, which keeps every column. A row's last "id"
  // column is the class's.
  const everyColumn = `
    SELECT *
    FROM professor
      LEFT JOIN distribution d on professor.id = d.professor_id
      LEFT JOIN termdistribution t on d.id = t.dist_id
      LEFT JOIN classdistribution c on d.class_id = c.id
    WHERE professor.id = $instructor_id
      AND c.campus = 'UMNTC'
    ORDER BY d.id, t.students, t.term`;

  await Promise.all(
    twinCities.map(async (id) => {
      const params = { $instructor_id: id };
      const rows = await query(everyColumn, params);

      assert.deepEqual(
        await query(INSTRUCTOR_CLASS_CARDS_SQL, params),
        rows.map((row) =>
          Object.fromEntries(
            CLASS_CARD_COLUMNS.map((name) => [name, row[name]])
          )
        )
      );
    })
  );
});
