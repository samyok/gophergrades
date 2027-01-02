import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import sqlite3 from "sqlite3";
import { toClassCodeParams } from "./classQueries.mjs";
import {
  groupSmallClasses,
  groupSmallSections,
  INSTRUCTOR_SMALL_CLASSES_SQL,
  SMALL_SECTIONS_SQL,
} from "./smallSections.mjs";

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

// `listed` is the first and last term the x500 has a small section in, in
// any class; left out, they are the row's own term.
const row = (
  name,
  term,
  { x500 = null, professorId = null, listed = [term, term] } = {}
) => ({
  instructor: name,
  x500,
  first_term: x500 ? listed[0] : null,
  last_term: x500 ? listed[1] : null,
  professor_id: professorId,
  has_page: professorId === null ? 0 : 1,
  term,
  sections: 1,
  students: 4,
});

const names = (rows) =>
  groupSmallSections(rows).map((instructor) => instructor.name);

test("a person's terms are one entry, newest first", () => {
  assert.deepEqual(
    groupSmallSections([
      row("Ada", 1239, { x500: "ada", professorId: 1 }),
      row("Ada", 1259, { x500: "ada", professorId: 1 }),
    ]),
    [
      {
        id: "ada",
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

test("two spellings under one x500 are one person, named as in the newest term", () => {
  const people = groupSmallSections([
    row("Allyson Foley", 1239, { x500: "foley263", professorId: 279 }),
    row("Ally Foley", 1259, { x500: "foley263", professorId: 10085 }),
  ]);
  assert.equal(people.length, 1);
  assert.equal(people[0].name, "Ally Foley");
  assert.equal(people[0].href, "/inst/10085");
  assert.deepEqual(
    people[0].terms.map(({ term }) => term),
    [1259, 1239]
  );
});

test("an x500 the registrar replaced is the same person as the new one", () => {
  const people = groupSmallSections([
    row("Betsy Maloney Leaf", 1233, { x500: "malo0069", listed: [1233, 1239] }),
    row("Betsy Maloney Leaf", 1253, {
      x500: "maloney",
      professorId: 9,
      listed: [1243, 1259],
    }),
    row("Betsy Maloney Leaf", 1243, { x500: "maloney", listed: [1243, 1259] }),
  ]);
  assert.deepEqual(
    people.map(({ id, href, terms }) => [id, href, terms.map((t) => t.term)]),
    [["maloney", "/inst/9", [1253, 1243, 1233]]]
  );
});

test("a replaced x500 that also had another spelling is still one person", () => {
  const rows = [
    row("Kate Hendel", 1249, { x500: "khendel", listed: [1249, 1253] }),
    row("Kate Hendel", 1243, { x500: "karlingh", listed: [1233, 1243] }),
    row("Kate Arlinghaus", 1233, { x500: "karlingh", listed: [1233, 1243] }),
  ];
  assert.deepEqual(names(rows), ["Kate Hendel"]);
  assert.deepEqual(names([...rows].reverse()), ["Kate Hendel"]);
});

test("two x500s listed in the same terms are two people with one name", () => {
  const people = groupSmallSections([
    row("Li Wang", 1259, { x500: "liwang", listed: [1233, 1259] }),
    row("Li Wang", 1233, { x500: "wang8818", listed: [1233, 1243] }),
  ]);
  assert.deepEqual(
    people.map(({ id }) => id),
    ["liwang", "wang8818"]
  );
});

test("an x500 first listed over a year after its namesake's last term is another person", () => {
  const people = groupSmallSections([
    row("Li Wang", 1259, { x500: "liwang", listed: [1259, 1259] }),
    row("Li Wang", 1233, { x500: "wang8818", listed: [1233, 1243] }),
  ]);
  assert.deepEqual(
    people.map(({ id }) => id),
    ["liwang", "wang8818"]
  );
});

test("a term without an x500 joins the one x500 the class has under that name", () => {
  const [kahnert, ...others] = groupSmallSections([
    row("Emily Kahnert", 1259, { x500: "kahnert", professorId: 7 }),
    row("Emily Kahnert", 1249),
  ]);
  assert.deepEqual(others, []);
  assert.equal(kahnert.href, "/inst/7");
  assert.deepEqual(
    kahnert.terms.map(({ term }) => term),
    [1259, 1249]
  );
});

test("a term without an x500 stays apart when two x500s share its name", () => {
  const people = groupSmallSections([
    row("Michael Wilson", 1259, { x500: "wilso198", listed: [1249, 1259] }),
    row("Michael Wilson", 1253, { x500: "wils0888", listed: [1233, 1253] }),
    row("Michael Wilson", 1249),
  ]);
  assert.deepEqual(
    people.map(({ id }) => id),
    ["wilso198", "wils0888", "Michael Wilson"]
  );
});

test("whoever taught most recently is first, then by name, and sections without an instructor are last", () => {
  assert.deepEqual(
    names([
      row("Unknown Instructor", 1259),
      row("Zed", 1249),
      row("Ada", 1249),
      row("Bo", 1259),
    ]),
    ["Bo", "Ada", "Zed", "Unknown Instructor"]
  );
});

test("an instructor without a matched professor, or whose professor has no page, is not linked", () => {
  const [unmatched, noPage] = groupSmallSections([
    row("Ada", 1259),
    { ...row("Bo", 1259, { x500: "bo", professorId: 5 }), has_page: 0 },
  ]);
  assert.equal(unmatched.href, null);
  assert.equal(noPage.href, null);
});

test("CSCI 4041 lists who taught its small sections and when", async () => {
  assert.deepEqual(await smallSectionsOf("csci4041"), [
    {
      id: "albrooks",
      name: "Alexi Brooks",
      href: "/inst/11039",
      terms: [{ term: 1259, sections: 1, students: 8 }],
    },
    // The registrar gives him no x500, so the page under his name is not
    // known to be his.
    {
      id: "Camden Sikes",
      name: "Camden Sikes",
      href: null,
      terms: [{ term: 1253, sections: 1, students: 8 }],
    },
    {
      id: "moen0017",
      name: "James Moen",
      href: "/inst/3240",
      terms: [{ term: 1243, sections: 1, students: 1 }],
    },
  ]);
});

test("the two Michael Wilsons, stored as one professor, are not linked to that page", async () => {
  const wilsons = (
    await Promise.all(["hort6011", "anth4329"].map(smallSectionsOf))
  )
    .flat()
    .filter(({ name }) => name === "Michael Wilson");
  assert.deepEqual(
    wilsons.map(({ id, name, href }) => [id, name, href]),
    [
      ["wils0888", "Michael Wilson", null],
      ["wilso198", "Michael Wilson", null],
    ]
  );
});

test("MLSP 5112 lists Ally Foley once, with the terms taught as Allyson", async () => {
  const foleys = (await smallSectionsOf("mlsp5112")).filter(({ name }) =>
    name.endsWith("Foley")
  );
  assert.deepEqual(
    foleys.map(({ name, terms }) => [name, terms.map(({ term }) => term)]),
    [["Ally Foley", [1259, 1249, 1239]]]
  );
});

test("CSCI 5994 names a renamed instructor as their page does", async () => {
  const favonia = (await smallSectionsOf("CSCI5994")).find(
    ({ id }) => id === "kbh"
  );
  assert.equal(favonia.name, "F. Favonia");
  assert.equal(favonia.href, "/inst/2564");
});

test("the classes a person taught under two x500s list them once", async () => {
  const listed = async (classCode, name) =>
    (await smallSectionsOf(classCode))
      .filter((instructor) => instructor.name === name)
      .map(({ id, href, terms }) => [id, href, terms.map((t) => t.term)]);
  assert.deepEqual(await listed("ci8075", "Betsy Maloney Leaf"), [
    ["maloney", null, [1253, 1243, 1233]],
  ]);
  assert.deepEqual(await listed("nurs7110", "Stephanie Delkoski"), [
    ["delko003", "/inst/8495", [1253, 1249, 1245, 1243, 1239, 1235, 1233]],
  ]);
  assert.deepEqual(await listed("pubh7994", "Katherine Hendel"), [
    ["khendel", "/inst/10273", [1253, 1249, 1243, 1233]],
  ]);
});

test("a class without small sections lists none", async () => {
  assert.deepEqual(await smallSectionsOf("nope1"), []);
});

const instructorClasses = (instructorId) =>
  new Promise((resolve, reject) => {
    db.all(
      INSTRUCTOR_SMALL_CLASSES_SQL,
      { $instructor_id: instructorId },
      (err, rows) =>
        err ? reject(err) : resolve(groupSmallClasses(rows, instructorId))
    );
  });

const termsByClass = (classes) =>
  classes.map(({ href, terms }) => [href, terms.map(({ term }) => term)]);

const classRow = (id, num, term, person = {}) => ({
  id,
  dept_abbr: "ME",
  course_num: num,
  class_desc: "Lab",
  term,
  sections: 1,
  students: 4,
  instructor: "Chris Hogan",
  x500: "hogan",
  professor_id: 1422,
  ...person,
});

test("an instructor's small classes are one entry each, the most recently taught first", () => {
  assert.deepEqual(
    groupSmallClasses(
      [
        classRow(1, "4090", 1239),
        classRow(2, "4031W", 1259),
        classRow(1, "4090", 1253),
        classRow(3, "1001", 1259),
      ],
      1422
    ),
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

test("an instructor's class lists their terms without an x500 and leaves out other people's", () => {
  const classes = groupSmallClasses(
    [
      classRow(1, "4090", 1253),
      classRow(1, "4090", 1239, { x500: null, professor_id: null }),
      classRow(1, "4090", 1259, {
        instructor: "Someone Else",
        x500: "else",
        professor_id: 7,
      }),
    ],
    1422
  );

  assert.deepEqual(termsByClass(classes), [["/class/ME4090", [1253, 1239]]]);
});

test("Chris Hogan's small classes are the ones he taught only in small sections", async () => {
  // He taught ME 4031W and ME 4090 only in small sections, and ME 8111 in a
  // small section as well as the graded ones on his card.
  assert.deepEqual(
    (await instructorClasses(1422)).map(({ href, terms }) => [href, terms]),
    [
      ["/class/ME4031W", [{ term: 1259, sections: 7, students: 58 }]],
      ["/class/ME4090", [{ term: 1253, sections: 1, students: 1 }]],
    ]
  );
});

test("Brynn Kraning's EPSY 5647 lists the term the registrar gave no x500 for", async () => {
  const classes = termsByClass(await instructorClasses(10121));

  assert.deepEqual(
    classes.find(([href]) => href === "/class/EPSY5647"),
    ["/class/EPSY5647", [1245, 1235]]
  );
});

test("ANSC 4096 lists every term of the x500 its two Rielles share", async () => {
  const classes = termsByClass(await instructorClasses(6577));

  assert.deepEqual(
    classes.find(([href]) => href === "/class/ANSC4096"),
    ["/class/ANSC4096", [1253, 1249, 1243, 1239, 1233]]
  );
});
