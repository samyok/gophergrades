import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import {
  CLASS_CODE_MATCHES_SQL,
  CLASS_LIBEDS_SQL,
  toClassCodeParams,
} from "./classQueries.mjs";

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
      toClassCodeParams(classCode),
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

const query = (sql, params = {}) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

test("every class code splits into the department and number of one class", async () => {
  const classes = await query(
    `SELECT dept_abbr AS "$class_dept", course_num AS "$class_number",
            COUNT(*) AS matches
     FROM classdistribution
     WHERE campus = 'UMNTC'
     GROUP BY dept_abbr, course_num`
  );

  assert.ok(classes.length > 0);
  classes.forEach((row) =>
    assert.deepEqual(
      {
        ...toClassCodeParams(row.$class_dept + row.$class_number),
        matches: 1,
      },
      row
    )
  );
});

test("finding a class goes straight to its row in the index", async () => {
  const [{ detail }] = await query(
    `EXPLAIN QUERY PLAN
     SELECT id
     FROM classdistribution
     WHERE campus = 'UMNTC' AND ${CLASS_CODE_MATCHES_SQL}`
  );

  assert.match(detail, /\(campus=\? AND dept_abbr=\? AND course_num=\?\)/);
});

// The page sorts tags itself, so their order out of the database is not pinned.
const sortedTags = (libEds) => JSON.parse(libEds).sort((a, b) => a.id - b.id);

const libEdsOf = async (classCode) => {
  const [row] = await query(
    `SELECT (${CLASS_LIBEDS_SQL}) AS libEds
     FROM classdistribution
     WHERE campus = 'UMNTC' AND ${CLASS_CODE_MATCHES_SQL}`,
    toClassCodeParams(classCode)
  );
  return sortedTags(row.libEds);
};

test("a class with liberal education tags lists them", async () => {
  assert.deepEqual(await libEdsOf("PHYS1302W"), [
    { name: "Writing Intensive", id: 1 },
    { name: "Physical Sciences", id: 16 },
  ]);
});

test("a class with no liberal education tags lists none", async () => {
  assert.deepEqual(await libEdsOf("CMGT4196"), []);
});

test("every class lists the tags grouping the whole table gives it", async () => {
  const perClass = await query(
    `SELECT id, (${CLASS_LIBEDS_SQL}) AS libEds FROM classdistribution`
  );
  const grouped = await query(
    `SELECT lat.right_id AS id,
            json_group_array(json_object('name', l.name, 'id', lat.left_id)) AS libEds
     FROM libedAssociationTable lat
              LEFT JOIN libEd l ON lat.left_id = l.id
     GROUP BY right_id`
  );
  const groupedById = new Map(grouped.map((row) => [row.id, row.libEds]));

  assert.ok(grouped.length > 0);
  perClass.forEach((row) => {
    assert.deepEqual(
      sortedTags(row.libEds),
      sortedTags(groupedById.get(row.id) ?? "[]")
    );
  });
});
