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
    $typed_name: withSingleSpaces(text),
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

test("a department without classes is not found", async () => {
  assert.deepEqual(await departmentCodes("anesthesiology"), []);
  assert.deepEqual(await departmentCodes("anes"), ["JPN"]);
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

test("an exact name typed without its space comes first", async () => {
  const names = await instructorNames("kho");
  assert.equal(names[0], "K Ho");
  assert.equal(names.length, 10);
});

test("last names starting with the text rank with first names", async () => {
  const names = await instructorNames("kim");
  assert.ok(names.includes("Kimberly Byrd"));
  assert.ok(names.includes("Suyon Kim"));
});

test("text in the middle of a name comes after names starting with it", async () => {
  // Angaluki Muaka is rated higher than Kim Todd
  const names = await instructorNames("kim");
  assert.ok(names.includes("Kim Todd"));
  assert.ok(!names.includes("Angaluki Muaka"));
});

test("either half of a hyphenated last name counts as its start", async () => {
  assert.ok((await instructorNames("yang")).includes("May Lee-Yang"));
  assert.equal((await instructorNames("lee-yang"))[0], "May Lee-Yang");
});
