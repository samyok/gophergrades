import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const utilSource = readFileSync(
  new URL("../../chrome-extension/plotter/util.js", import.meta.url),
  "utf8"
);

const context = vm.createContext({ console: { log() {}, debug() {} } });
vm.runInContext(utilSource, context);
const locations = vm.runInContext("locations", context);

// same lookup as plotter/main.js
const findLocation = (name) => locations.find((loc) => loc.location === name);

// building names as returned by the Schedule Builder sections API
// (room.building), spring 2027
const scheduleBuilderNames = [
  "Marilyn Carlson Nelson Hall",
  "Learning & Environmental Sci",
  "Social Sciences Building",
  "Nils Hasselmo Hall",
  "Shevlin Hall",
  "Health Sciences Education Cent",
  "Kenneth H Keller Hall",
  "Walter F. Mondale Hall",
  "Densford Hall",
  "Walter W Heller Hall",
  "Physics and Nanotechnology",
];

scheduleBuilderNames.forEach((name) => {
  test(`the map has a location for "${name}"`, () => {
    assert.ok(findLocation(name));
  });
});

test("renamed buildings keep their place on the map", () => {
  const { x, y } = findLocation("Marilyn Carlson Nelson Hall");
  assert.deepEqual({ x, y }, { x: 146, y: 1174 });
});
