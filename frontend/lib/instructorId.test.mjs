import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { isInstructorId } from "./instructorId.mjs";
import { INSTRUCTOR_INFO_SQL } from "./instructorQueries.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const instructorInfo = (id) =>
  new Promise((resolve, reject) => {
    db.all(INSTRUCTOR_INFO_SQL, { $instructor_id: id }, (err, rows) =>
      err ? reject(err) : resolve(rows)
    );
  });

const OTHER_SPELLINGS = ["1000.0", "1e3", " 1000", "1000 ", "+1000", "01000"];

test("an id in plain digits is an instructor id", () => {
  assert.equal(isInstructorId("1"), true);
  assert.equal(isInstructorId("1000"), true);
});

test("other spellings the database reads as the same id are rejected", async () => {
  const [instructor] = await instructorInfo("1000");
  assert.equal(instructor.id, 1000);

  await Promise.all(
    OTHER_SPELLINGS.map(async (spelling) => {
      const [coerced] = await instructorInfo(spelling);
      assert.equal(coerced?.id, 1000, `the database coerces "${spelling}"`);
      assert.equal(isInstructorId(spelling), false, `"${spelling}"`);
    })
  );
});

test("text that is not a number is rejected", () => {
  ["", "abc", "0x10", "0", "-1", "١٢", undefined].forEach((value) => {
    assert.equal(isInstructorId(value), false, `${value}`);
  });
});
