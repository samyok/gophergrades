import assert from "node:assert/strict";
import { after, test } from "node:test";
import sqlite3 from "sqlite3";
import { LIKE_ESCAPE, toContainsPattern } from "./likePattern.js";

const db = new sqlite3.Database(":memory:");
after(() => db.close());

const isMatch = (value, search) =>
  new Promise((resolve, reject) => {
    db.get(
      "SELECT $value LIKE $pattern ESCAPE $escape AS matched",
      {
        $value: value,
        $pattern: toContainsPattern(search),
        $escape: LIKE_ESCAPE,
      },
      (err, row) => (err ? reject(err) : resolve(row.matched === 1))
    );
  });

test("plain text matches anywhere, case-insensitively", async () => {
  assert.equal(await isMatch("CSCI4041", "sci40"), true);
  assert.equal(await isMatch("CSCI4041", "math"), false);
});

test("% only matches a literal percent sign", async () => {
  assert.equal(await isMatch("CSCI4041", "%"), false);
  assert.equal(await isMatch("PSY1001", "100%"), false);
  assert.equal(await isMatch("100%online", "100%"), true);
});

test("_ only matches a literal underscore", async () => {
  assert.equal(await isMatch("CSCI4041", "_"), false);
  assert.equal(await isMatch("CSCI4041", "cs_i"), false);
  assert.equal(await isMatch("cs_i", "cs_i"), true);
});

test("the escape character itself is matched literally", async () => {
  assert.equal(await isMatch("CSCI4041", "\\"), false);
  assert.equal(await isMatch("a\\%b", "\\%"), true);
  assert.equal(await isMatch("a%b", "\\%"), false);
});
