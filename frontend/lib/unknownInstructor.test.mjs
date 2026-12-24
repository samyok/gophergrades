import assert from "node:assert/strict";
import test from "node:test";
import { hasUnknownInstructor } from "./unknownInstructor.mjs";

test("is true when a class has Unknown Instructor data", () => {
  assert.equal(
    hasUnknownInstructor([
      { professor_name: "Goldy Gopher" },
      { professor_name: "Unknown Instructor" },
    ]),
    true
  );
});

test("is false when every section has a named instructor", () => {
  assert.equal(
    hasUnknownInstructor([{ professor_name: "Goldy Gopher" }]),
    false
  );
  assert.equal(hasUnknownInstructor([]), false);
});
