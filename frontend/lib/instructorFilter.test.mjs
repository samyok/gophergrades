import assert from "node:assert/strict";
import { test } from "node:test";
import { filterByInstructor } from "./instructorFilter.mjs";

const names = (instructors, filter) =>
  filterByInstructor(instructors, (name) => name, filter);

// WRIT 1301, in the order the class page lists them.
const WRIT1301 = ["Aleisha Smith-Thornton", "Gregory Smith", "Jasmine Tang"];

test("a last name does not match a longer hyphenated last name", () => {
  assert.deepEqual(names(WRIT1301, "Smith"), ["Gregory Smith"]);
});

test("a hyphenated last name matches as a whole", () => {
  assert.deepEqual(names(WRIT1301, "Smith-Thornton"), [
    "Aleisha Smith-Thornton",
  ]);
});

test("a last name does not match inside other names", () => {
  const instructors = ["Gavin O-li-ver", "Olivia Lim", "Wei Li"];
  assert.deepEqual(names(instructors, "Li"), ["Wei Li"]);
});

test("matching ignores case and surrounding spaces", () => {
  assert.deepEqual(names(WRIT1301, " smith "), ["Gregory Smith"]);
});

test("instructors sharing a last name are all returned", () => {
  const instructors = ["Gregory Smith", "Anna Smith", "Jasmine Tang"];
  assert.deepEqual(names(instructors, "Smith"), [
    "Gregory Smith",
    "Anna Smith",
  ]);
});

test("without a last-name match, part of a hyphenated last name matches", () => {
  assert.deepEqual(names(WRIT1301, "Thornton"), ["Aleisha Smith-Thornton"]);
});

test("a filter that is only inside a name matches nobody", () => {
  // AAS 3303W has no instructor named Li.
  assert.deepEqual(names(["Charlie Saini", "Jasmine Tang"], "Li"), []);
});

test("no instructor matching the filter returns nothing", () => {
  assert.deepEqual(names(WRIT1301, "Kauffman"), []);
});

// PSY 1001 has grades for two instructors named Wang.
const PSY1001 = ["Jessica Wang", "Angela Wang", "Liza Meredith"];

test("a full name leaves out another instructor with the same last name", () => {
  assert.deepEqual(names(PSY1001, "Angela Wang"), ["Angela Wang"]);
  assert.deepEqual(names(PSY1001, " angela  WANG "), ["Angela Wang"]);
});

test("a full name finds an instructor stored without the middle name", () => {
  // Schedule Builder lists STAT 3021's "Seung Lee" as "Seung Won Lee".
  const instructors = ["Jeonghwan Lee", "Seung Lee"];
  assert.deepEqual(names(instructors, "Seung Won Lee"), ["Seung Lee"]);
});

test("a first name nobody with the last name has keeps all of them", () => {
  // CLA 3002's section is taught by a Yang with no grades in it yet.
  const instructors = ["Marlena Yang", "Tonny Yang"];
  assert.deepEqual(names(instructors, "Samantha Yang"), instructors);
  // An instructor stored by last name alone has no first name to differ.
  assert.deepEqual(names(["Anderson"], "Lisa Anderson"), ["Anderson"]);
});

test("a full name matches part of a hyphenated last name by first name too", () => {
  const instructors = ["Aleisha Smith-Thornton", "Dana Jones-Thornton"];
  assert.deepEqual(names(instructors, "Dana Thornton"), [
    "Dana Jones-Thornton",
  ]);
});
