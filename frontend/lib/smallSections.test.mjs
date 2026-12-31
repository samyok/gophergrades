import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { toClassCodeParams } from "./classQueries.mjs";
import { groupSmallSections, SMALL_SECTIONS_SQL } from "./smallSections.mjs";

const db = new sqlite3.Database(
  fileURLToPath(new URL("../../ProcessedData.db", import.meta.url)),
  sqlite3.OPEN_READONLY
);
after(() => db.close());

const smallSectionsOf = (classCode) =>
  new Promise((resolve, reject) => {
    db.all(SMALL_SECTIONS_SQL, toClassCodeParams(classCode), (err, rows) =>
      err ? reject(err) : resolve(groupSmallSections(rows))
    );
  });

const row = (id, name, term, hasPage = 1) => ({
  professor_id: id,
  professor_name: name,
  term,
  sections: 1,
  students: 4,
  has_page: hasPage,
});

test("an instructor's terms are one entry, newest first", () => {
  assert.deepEqual(
    groupSmallSections([row(1, "Ada", 1239), row(1, "Ada", 1259)]),
    [
      {
        id: 1,
        name: "Ada",
        href: "/inst/1",
        terms: [
          { term: 1259, sections: 1, students: 4 },
          { term: 1239, sections: 1, students: 4 },
        ],
      },
    ]
  );
});

test("whoever taught most recently is first, then by name, and sections without an instructor are last", () => {
  const names = groupSmallSections([
    row(7810, "Unknown Instructor", 1259),
    row(1, "Zed", 1249),
    row(2, "Ada", 1249),
    row(3, "Bo", 1259),
  ]).map((instructor) => instructor.name);
  assert.deepEqual(names, ["Bo", "Ada", "Zed", "Unknown Instructor"]);
});

test("only an instructor with a page is linked", () => {
  const [unlisted, unknown] = groupSmallSections([
    row(5, "No Page", 1259, 0),
    row(7810, "Unknown Instructor", 1259),
  ]);
  assert.equal(unlisted.href, null);
  assert.equal(unknown.href, null);
});

test("CSCI 4041 lists who taught its small sections and when", async () => {
  assert.deepEqual(await smallSectionsOf("csci4041"), [
    {
      id: 11039,
      name: "Alexi Brooks",
      href: "/inst/11039",
      terms: [{ term: 1259, sections: 1, students: 8 }],
    },
    {
      id: 10015,
      name: "Camden Sikes",
      href: "/inst/10015",
      terms: [{ term: 1253, sections: 1, students: 8 }],
    },
    {
      id: 3240,
      name: "James Moen",
      href: "/inst/3240",
      terms: [{ term: 1243, sections: 1, students: 1 }],
    },
  ]);
});

test("a class without small sections lists none", async () => {
  assert.deepEqual(await smallSectionsOf("nope1"), []);
});
