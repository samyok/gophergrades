import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import {
  DEPARTMENT_SEARCH_SQL,
  INSTRUCTOR_SEARCH_SQL,
  withSingleSpaces,
} from "./searchQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const query = (sql, params) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

// The parameters getSearch builds, for text without LIKE wildcards.
const departmentCodes = async (text) => {
  const typed = text.replace(/ /g, "");
  const typedName = withSingleSpaces(text);
  const rows = await query(DEPARTMENT_SEARCH_SQL, {
    $search: `%${typed}%`,
    $name_search: `%${typedName}%`,
    $escape: "\\",
    $typed: typed,
    $typed_name: typedName,
  });
  return rows.map((row) => row.dept_abbr);
};

const instructorNames = async (text) => {
  const typed = text.replace(/ /g, "");
  const rows = await query(INSTRUCTOR_SEARCH_SQL, {
    $search: `%${typed}%`,
    $escape: "\\",
    $typed: typed,
  });
  return rows.map((row) => row.name);
};

test("a department is found by a name of several words", async () => {
  assert.deepEqual(await departmentCodes("computer science"), ["CSCI"]);
});

test("a department is found by its full name with punctuation", async () => {
  assert.deepEqual(await departmentCodes("Ag Educ, Comm & Mktg"), ["AECM"]);
});

test("a department is still found by one word of its name", async () => {
  assert.deepEqual(await departmentCodes("computer"), ["CSCI", "EE"]);
});

test("a department is still found by its code", async () => {
  assert.deepEqual(await departmentCodes("csci"), ["CSCI"]);
});

test("spaces around and between the words do not matter", async () => {
  assert.deepEqual(await departmentCodes(" computer  science "), ["CSCI"]);
});

test("a code typed with spaces still finds its department", async () => {
  assert.deepEqual(await departmentCodes("cs ci"), ["CSCI"]);
});

test("a name stored with a doubled space is found", async () => {
  assert.deepEqual(await departmentCodes("English: Literature"), ["ENGL"]);
  assert.deepEqual(await departmentCodes("English:  Literature"), ["ENGL"]);
});

["me", "pa", "th", "st", "uc", "ie"].forEach((code) => {
  test(`the department with the exact code "${code}" comes first`, async () => {
    const codes = await departmentCodes(code);
    assert.equal(codes[0], code.toUpperCase());
    assert.equal(codes.length, 10);
  });
});

test("departments go exact name first, then names starting with it", async () => {
  assert.deepEqual(await departmentCodes("history"), [
    "HIST",
    "HMED",
    "HSCI",
    "ARTH",
  ]);
});

["Lee", "Li"].forEach((name) => {
  test(`the instructor named exactly "${name}" comes first`, async () => {
    const names = await instructorNames(name.toLowerCase());
    assert.equal(names[0], name);
    assert.equal(names.length, 10);
  });
});

test("instructors whose name starts with the text come before the rest", async () => {
  const names = await instructorNames("grant");
  const firstOther = names.findIndex((name) => !name.startsWith("Grant"));
  assert.deepEqual(names.slice(firstOther), ["Leslie Grant", "Ken Grant"]);
});
