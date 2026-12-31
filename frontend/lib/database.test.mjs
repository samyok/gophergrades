import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { createQuery } from "./database.mjs";

let folder;
before(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "gophergrades-db-"));
});
after(() => rm(folder, { recursive: true }));

const createDatabase = (dbPath) =>
  new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath);
    db.exec(
      "CREATE TABLE class (code TEXT); INSERT INTO class VALUES ('CSCI 2041')"
    );
    db.close((err) => (err ? reject(err) : resolve()));
  });

test("a query on the shipped database returns its rows", async () => {
  const query = createQuery(
    fileURLToPath(new URL("../../ProcessedData.db", import.meta.url))
  );
  const rows = await query(
    "SELECT dept_abbr FROM classdistribution WHERE dept_abbr = $dept LIMIT 1",
    { $dept: "CSCI" }
  );
  assert.deepEqual(rows, [{ dept_abbr: "CSCI" }]);
});

test(
  "a query fails when the database file is missing",
  { timeout: 2000 },
  async () => {
    const query = createQuery(path.join(folder, "missing.db"));
    await assert.rejects(query("SELECT 1"), { code: "SQLITE_CANTOPEN" });
    await assert.rejects(query("SELECT 1"), { code: "SQLITE_CANTOPEN" });
  }
);

test(
  "queries work once a missing database file is back",
  { timeout: 2000 },
  async () => {
    const dbPath = path.join(folder, "restored.db");
    const query = createQuery(dbPath);
    await assert.rejects(query("SELECT 1"), { code: "SQLITE_CANTOPEN" });
    await createDatabase(dbPath);
    assert.deepEqual(await query("SELECT code FROM class"), [
      { code: "CSCI 2041" },
    ]);
  }
);

test("a prepared query returns the rows of each run", async () => {
  const query = createQuery(
    fileURLToPath(new URL("../../ProcessedData.db", import.meta.url))
  );
  const departmentOf = query.prepared(
    "SELECT dept_abbr FROM classdistribution WHERE dept_abbr = $dept LIMIT 1"
  );
  assert.deepEqual(
    await Promise.all(
      ["CSCI", "MATH", "NONE", "CSCI"].map(($dept) => departmentOf({ $dept }))
    ),
    [
      [{ dept_abbr: "CSCI" }],
      [{ dept_abbr: "MATH" }],
      [],
      [{ dept_abbr: "CSCI" }],
    ]
  );
});

test(
  "a prepared query works once a missing database file is back",
  { timeout: 2000 },
  async () => {
    const dbPath = path.join(folder, "prepared.db");
    const codes = createQuery(dbPath).prepared("SELECT code FROM class");
    await assert.rejects(codes(), { code: "SQLITE_CANTOPEN" });
    await createDatabase(dbPath);
    assert.deepEqual(await codes(), [{ code: "CSCI 2041" }]);
  }
);
