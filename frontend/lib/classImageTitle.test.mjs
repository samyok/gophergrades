import assert from "node:assert/strict";
import { test } from "node:test";
import { classImageTitle } from "./classImageTitle.js";

// Shape of `data` returned by /api/class/CSCI1133, which has no `class_name`.
const classData = {
  id: 87,
  campus: "UMNTC",
  dept_abbr: "CSCI",
  course_num: "1133",
  class_desc: "Introduction to Computing and Programming Concepts",
};

test("titles the preview image from the class API response", () => {
  assert.equal(
    classImageTitle(classData),
    "CSCI 1133: Introduction to Computing and Programming Concepts"
  );
});
