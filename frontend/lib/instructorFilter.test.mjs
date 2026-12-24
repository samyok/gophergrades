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
