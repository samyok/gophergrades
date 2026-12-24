import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { DEPARTMENT_SEARCH_SQL, withSingleSpaces } from "./searchQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

// The patterns getSearch builds, for text without LIKE wildcards.
const departmentCodes = (typed) =>
  new Promise((resolve, reject) => {
    db.all(
      DEPARTMENT_SEARCH_SQL,
      {
        $name_search: `%${withSingleSpaces(typed)}%`,
        $search: `%${typed.replace(/ /g, "")}%`,
        $escape: "\\",
      },
      (err, rows) =>
        err ? reject(err) : resolve(rows.map((row) => row.dept_abbr))
    );
  });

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
