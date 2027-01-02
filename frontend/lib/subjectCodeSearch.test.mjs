import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

const { getSearch } = require("./db.js");

const classesFor = async (search) =>
  (await getSearch(search)).classes.map(
    ({ class_name: name, no_grades: noGrades = false }) => ({ name, noGrades })
  );
const isOf =
  (code) =>
  ({ name, noGrades }) =>
    name.startsWith(`${code} `) && noGrades;

["ENDO", "endo", " Endo ", "DT", "PED"].forEach((typed) => {
  test(`"${typed}" lists ten of the classes of a subject without grades`, async () => {
    const classes = await classesFor(typed);
    assert.equal(classes.length, 10);
    assert.ok(classes.every(isOf(typed.trim().toUpperCase())));
  });
});

test("a subject with few classes lists them before the titles with its letters", async () => {
  const classes = await classesFor("OPH");
  assert.equal(classes.length, 10);
  assert.ok(classes.slice(0, 8).every(isOf("OPH")));
  assert.ok(classes.slice(8).every(({ noGrades }) => !noGrades));
});

test("a subject whose name is its code lists its classes", async () => {
  const classes = await classesFor("POP");
  assert.ok(classes.slice(0, 2).every(isOf("POP")));
});

test("a code typed with a hyphen after it keeps the title it is part of first", async () => {
  const [first] = await classesFor("EMS-");
  assert.equal(first.name, "SENG 5130");
});

test("a longer search keeps the classes with grades first", async () => {
  const [first] = await classesFor("endodontic");
  assert.equal(first.noGrades, false);
});

// The keys next to Enter and Backspace: "]", "[", "\\", "=" and "`".
test("a stray bracket, backslash, equals sign or backtick is not searched for", async () => {
  const strayMarks = ["]", "[", "\\", "=", "`"];
  const expectSame = async (text) => {
    const found = await getSearch(text);
    const { departments, classes, professors } = found;
    assert.notEqual(
      departments.length + classes.length + professors.length,
      0,
      text
    );
    const [first, ...rest] = text.split(" ");
    await Promise.all(
      [
        ...strayMarks.flatMap((mark) => [
          `${text}${mark}`,
          `${mark}${text}`,
          [`${first}${mark}`, ...rest].join(" "),
        ]),
        `[${text}]`,
      ].map(async (typed) =>
        assert.deepEqual(await getSearch(typed), found, typed)
      )
    );
  };
  await expectSame("psy 3604");
  await expectSame("csci 404");
  await expectSame("calculus ii.");
  await expectSame("3101");
  await expectSame("hasday");
  await expectSame("csci");
  await expectSame("endo");
});

test("the brackets a title is written with are still searched for", async () => {
  const classNames = async (search) =>
    (await getSearch(search)).classes.map(({ class_name: name }) => name);
  assert.deepEqual(await classNames("[r]evolutions"), ["MONT 3025W"]);
  assert.deepEqual(await classNames("[french [r]evolutions]"), ["MONT 3025W"]);
  assert.deepEqual(await classNames("french [r]evolutions transformations"), [
    "MONT 3025W",
  ]);
});
