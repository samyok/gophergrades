import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { getSearch } = require("./db.js");

const classesFor = async (search) =>
  (await getSearch(search)).classes.map(
    ({ class_name: name, no_grades: noGrades = false }) => ({ name, noGrades })
  );

[
  ["CI 1903", "CI 1903"],
  ["ci1903", "CI 1903"],
  ["TH 8888", "TH 8888"],
  ["Islam", "LANG 1651"],
  ["Islam.", "LANG 1651"],
  ["Topics in Empirical Research I.", "ACCT 8801"],
].forEach(([typed, name]) => {
  test(`"${typed}" lists ${name}, a class without grades, first`, async () => {
    const [first] = await classesFor(typed);
    assert.deepEqual(first, { name, noGrades: true });
  });
});

test("the classes found by part of a code keep their order after the one typed", async () => {
  const classes = await classesFor("CI 1903");
  assert.deepEqual(classes, [
    { name: "CI 1903", noGrades: true },
    { name: "ESCI 1903", noGrades: false },
  ]);
});

test("a class with grades whose title is the search stays first", async () => {
  const [first] = await classesFor("physiology");
  assert.deepEqual(first, { name: "INMD 6814", noGrades: false });
});

test("a search that is part of a title keeps the classes with grades first", async () => {
  const classes = await classesFor("Isla");
  assert.equal(classes.length, 10);
  assert.ok(classes.every(({ noGrades }) => !noGrades));
});

test("a class with grades whose title ends in the typed period stays first", async () => {
  const [first] = await classesFor(
    "The Bible: Context and Interpretation, World of the Hebrew Bible."
  );
  assert.deepEqual(first, { name: "CNRC 1201", noGrades: false });
});

test("a search that titles hold as typed is not looked up without its marks", async () => {
  const classes = await classesFor("Seminar:");
  assert.equal(classes.length, 10);
  assert.ok(classes.every(({ noGrades }) => !noGrades));
});
