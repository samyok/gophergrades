import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { CLASS_HAS_GRADES_SQL } from "./classQueries.mjs";
import {
  DEPARTMENT_CLASS_CARDS_SQL,
  DEPARTMENT_CLASSES_WITHOUT_GRADES_SQL,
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

// A class without grades (see CLASS_HAS_GRADES_SQL) is on no department page.
const TWIN_CITIES_CLASS_DEPARTMENTS = `
  SELECT dept_abbr FROM classdistribution
  WHERE campus = 'UMNTC' AND ${CLASS_HAS_GRADES_SQL}`;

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

test("a department whose classes all ran without grades is not found", async () => {
  const [department] = await query(
    `SELECT dept_abbr FROM classdistribution
     WHERE campus = 'UMNTC'
     GROUP BY dept_abbr
     HAVING MAX(total_students) = 0`
  );

  assert.deepEqual(
    await departmentCodes(DEPARTMENT_INFO_SQL, {
      $dept_code: department.dept_abbr,
    }),
    []
  );
  assert.deepEqual(
    await query(DEPARTMENT_CLASS_CARDS_SQL, {
      $dept_code: department.dept_abbr,
    }),
    []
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

test("class cards carry only the columns the department page reads", async () => {
  const [card] = await query(DEPARTMENT_CLASS_CARDS_SQL, {
    $dept_code: "CSCI",
  });

  assert.deepEqual(Object.keys(card), [
    "id",
    "dept_abbr",
    "course_num",
    "class_desc",
    "total_students",
    "total_grades",
  ]);
});

test("class cards list every Twin Cities class with grades of each department in course order", async () => {
  const everyClass = await query(
    `SELECT id, dept_abbr, course_num, class_desc, total_students, total_grades
     FROM classdistribution
     WHERE campus = 'UMNTC' AND ${CLASS_HAS_GRADES_SQL}
     ORDER BY course_num ASC`
  );

  await Promise.all(
    withClasses.map(async (code) =>
      assert.deepEqual(
        await query(DEPARTMENT_CLASS_CARDS_SQL, { $dept_code: code }),
        everyClass.filter((row) => row.dept_abbr === code)
      )
    )
  );
});

test("classes without grades are the rest of each department's Twin Cities classes, in course order", async () => {
  const everyClass = await query(
    `SELECT dept_abbr, course_num, class_desc
     FROM classdistribution
     WHERE campus = 'UMNTC' AND NOT (${CLASS_HAS_GRADES_SQL})
     ORDER BY course_num ASC`
  );
  assert.notEqual(everyClass.length, 0);

  await Promise.all(
    withClasses.map(async (code) =>
      assert.deepEqual(
        await query(DEPARTMENT_CLASSES_WITHOUT_GRADES_SQL, {
          $dept_code: code,
        }),
        everyClass
          .filter((row) => row.dept_abbr === code)
          .map(({ course_num, class_desc }) => ({ course_num, class_desc }))
      )
    )
  );
});
