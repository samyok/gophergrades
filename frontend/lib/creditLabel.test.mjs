import assert from "node:assert/strict";
import { test } from "node:test";
import { creditLabel } from "./creditLabel.mjs";

test("exactly one credit reads as a singular", () => {
  assert.equal(creditLabel(1, 1), "1 Credit");
});

test("fractional credits below one read as a plural", () => {
  assert.equal(creditLabel(0.5, 0.5), "0.5 Credits");
  assert.equal(creditLabel(0.7, 0.7), "0.7 Credits");
});

test("fractional credits above one read as a plural", () => {
  assert.equal(creditLabel(1.5, 1.5), "1.5 Credits");
});

test("whole credits above one read as a plural", () => {
  assert.equal(creditLabel(3, 3), "3 Credits");
});

test("a range shows both ends and reads as a plural", () => {
  assert.equal(creditLabel(1, 4), "1-4 Credits");
  assert.equal(creditLabel(0.5, 1.5), "0.5-1.5 Credits");
});

test("a range ending at one credit reads as a plural", () => {
  assert.equal(creditLabel(0, 1), "0-1 Credits");
  assert.equal(creditLabel(0.5, 1), "0.5-1 Credits");
});
