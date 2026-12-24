import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classDescription,
  departmentDescription,
  instructorDescription,
} from "./pageDescriptions.mjs";

test("a class is described by its code, name and student count", () => {
  assert.equal(
    classDescription({
      dept_abbr: "CSCI",
      course_num: "2041",
      class_desc: "Advanced Programming Principles",
      total_students: 6548,
    }),
    "Grade distributions for CSCI 2041: Advanced Programming Principles at the University of Minnesota, by instructor, from 6,548 students."
  );
});

test("an instructor is described by name, class count and student count", () => {
  assert.equal(
    instructorDescription({ name: "Neil McKay", classes: 4, students: 1203 }),
    "Grade distributions for Neil McKay at the University of Minnesota: 4 classes and 1,203 students."
  );
});

test("a single class or student reads as a singular", () => {
  assert.equal(
    instructorDescription({ name: "Neil McKay", classes: 1, students: 1 }),
    "Grade distributions for Neil McKay at the University of Minnesota: 1 class and 1 student."
  );
});

test("a department is described by its name, code and class count", () => {
  assert.equal(
    departmentDescription({
      dept_abbr: "CSCI",
      dept_name: "Computer Science",
      classes: 152,
    }),
    "Grade distributions for 152 classes in Computer Science (CSCI) at the University of Minnesota."
  );
});
