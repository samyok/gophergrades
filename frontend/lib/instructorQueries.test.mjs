import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import {
  groupSmallClasses,
  EVERY_INSTRUCTOR_SQL,
  INSTRUCTOR_CLASS_CARDS_SQL,
  INSTRUCTOR_INFO_SQL,
  INSTRUCTOR_SMALL_CLASSES_SQL,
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

const smallClassRow = (id, num, term) => ({
  id,
  dept_abbr: "ME",
  course_num: num,
  class_desc: "Lab",
  term,
  sections: 1,
  students: 4,
});

test("small classes are one entry each, the most recently taught first", () => {
  assert.deepEqual(
    groupSmallClasses([
      smallClassRow(1, "4090", 1239),
      smallClassRow(2, "4031W", 1259),
      smallClassRow(1, "4090", 1253),
      smallClassRow(3, "1001", 1259),
    ]),
    [
      {
        id: 3,
        name: "ME 1001: Lab",
        href: "/class/ME1001",
        terms: [{ term: 1259, sections: 1, students: 4 }],
      },
      {
        id: 2,
        name: "ME 4031W: Lab",
        href: "/class/ME4031W",
        terms: [{ term: 1259, sections: 1, students: 4 }],
      },
      {
        id: 1,
        name: "ME 4090: Lab",
        href: "/class/ME4090",
        terms: [
          { term: 1253, sections: 1, students: 4 },
          { term: 1239, sections: 1, students: 4 },
        ],
      },
    ]
  );
});

test("an instructor's small classes are the ones taught only in small sections", async () => {
  // Chris Hogan taught ME 4031W and ME 4090 only in small sections, and
  // ME 8111 in a small section as well as the graded ones on his card.
  const classes = groupSmallClasses(
    await query(INSTRUCTOR_SMALL_CLASSES_SQL, { $instructor_id: 1422 })
  );

  assert.deepEqual(
    classes.map(({ href, terms }) => [href, terms]),
    [
      ["/class/ME4031W", [{ term: 1259, sections: 7, students: 58 }]],
      ["/class/ME4090", [{ term: 1253, sections: 1, students: 1 }]],
    ]
  );
});

test("no small class of an instructor is also one of their class cards", async () => {
  const rows = await query(`
    SELECT s.professor_id, s.class_id
    FROM smallsectionterm s
    WHERE s.professor_id IS NOT NULL`);
  const carded = new Set(
    (await query(`SELECT professor_id, class_id FROM distribution`)).map(
      (d) => `${d.professor_id}-${d.class_id}`
    )
  );
  const [id] = rows
    .filter((s) => carded.has(`${s.professor_id}-${s.class_id}`))
    .map((s) => s.professor_id);
  assert.notEqual(id, undefined);

  const cards = await query(INSTRUCTOR_CLASS_CARDS_SQL, { $instructor_id: id });
  const small = await query(INSTRUCTOR_SMALL_CLASSES_SQL, {
    $instructor_id: id,
  });

  const cardIds = new Set(cards.map((card) => card.id));
  assert.deepEqual(
    small.filter((row) => cardIds.has(row.id)),
    []
  );
});
