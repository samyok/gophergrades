import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasSingleNamedInstructor,
  hasUnknownAmongNamed,
  smallInstructorNotice,
  staticEmbedData,
} from "./staticEmbed.mjs";

const INFO = {
  id: 7,
  campus: "UMNTC",
  dept_abbr: "WRIT",
  course_num: "1301",
  class_desc: "University Writing",
  total_students: 30,
  total_grades: { A: 20, B: 10 },
  onestop_desc: "A long catalog description.",
  srt_vals: "{}",
  libEds: [],
};

const distribution = (name, terms) => ({
  professor_name: name,
  professor_id: 1,
  professor_RMP_score: 4.5,
  distribution_id: 2,
  term: terms[0],
  students: 5 * terms.length,
  grades: { A: 5 * terms.length },
  terms: terms.map((term) => ({ term, grades: { A: 5 }, students: 5 })),
});

const SMITH = distribution("Gregory Smith", [1233, 1239]);
const THORNTON = distribution("Aleisha Smith-Thornton", [1233]);
const UNKNOWN = distribution("Unknown Instructor", [1203]);

const EMBED_INFO = {
  id: 7,
  dept_abbr: "WRIT",
  course_num: "1301",
  class_desc: "University Writing",
  total_students: 30,
  total_grades: { A: 20, B: 10 },
};

test("the all-instructors embed carries the class totals and no instructor grades", () => {
  assert.deepEqual(staticEmbedData(INFO, [SMITH, UNKNOWN], "all"), {
    ...EMBED_INFO,
    distributions: [],
  });
});

test("the unknown-instructor note is only for classes that also have a named instructor", () => {
  assert.equal(hasUnknownAmongNamed([SMITH, UNKNOWN]), true);
  assert.equal(hasUnknownAmongNamed([UNKNOWN]), false);
  assert.equal(hasUnknownAmongNamed([SMITH, THORNTON]), false);
});

test("an instructor embed carries that instructor, with terms but not their grades", () => {
  assert.deepEqual(staticEmbedData(INFO, [SMITH, THORNTON, UNKNOWN], "smith"), {
    ...EMBED_INFO,
    distributions: [{ ...SMITH, terms: [{ term: 1233 }, { term: 1239 }] }],
  });
});

test("an instructor embed carries nobody when no name matches", () => {
  const { distributions } = staticEmbedData(INFO, [SMITH], "Kauffman");
  assert.deepEqual(distributions, []);
});

test("a co-taught section's embed carries the first listed instructor who has grades", () => {
  const smith = { ...SMITH, terms: [{ term: 1233 }, { term: 1239 }] };
  const embed = (filter) =>
    staticEmbedData(INFO, [SMITH, THORNTON, UNKNOWN], filter).distributions;

  assert.deepEqual(embed("Newcomer,Smith"), [smith]);
  assert.deepEqual(embed("Smith,Newcomer"), [smith]);
  assert.deepEqual(embed("Newcomer,Stranger"), []);
});

test("a co-teacher's whole last name comes before another's part of a hyphenated one", () => {
  const other = distribution("Dana Jones-Thornton", [1239]);
  const embed = (filter) =>
    staticEmbedData(INFO, [SMITH, THORNTON, other], filter).distributions;

  assert.deepEqual(embed("Thornton,Smith-Thornton"), [
    { ...THORNTON, terms: [{ term: 1233 }] },
  ]);
  assert.equal(embed("Newcomer,Thornton").length, 2);
});

test("an embed looks for the first ten names of its filter only", () => {
  const embed = (filter) =>
    staticEmbedData(INFO, [SMITH], filter).distributions.length;
  const strangers = (count) => Array(count).fill("Stranger").join(",");

  assert.equal(embed(`${strangers(9)},Smith`), 1);
  assert.equal(embed(`${strangers(10)},Smith`), 0);
});

test("a section's embed leaves out another instructor with its instructor's last name", () => {
  const anna = distribution("Anna Smith", [1239]);
  const embed = (filter) =>
    staticEmbedData(INFO, [SMITH, anna, THORNTON], filter).distributions.map(
      (dist) => dist.professor_name
    );

  assert.deepEqual(embed("Anna Smith"), ["Anna Smith"]);
  assert.deepEqual(embed("Newcomer Stranger,Anna Smith"), ["Anna Smith"]);
  // an extension from before full names asks by last name alone
  assert.deepEqual(embed("Smith"), ["Gregory Smith", "Anna Smith"]);
});

test("a class has a single named instructor only when one person taught it all", () => {
  assert.equal(hasSingleNamedInstructor([SMITH]), true);
  assert.equal(hasSingleNamedInstructor([SMITH, THORNTON]), false);
  assert.equal(hasSingleNamedInstructor([SMITH, UNKNOWN]), false);
  assert.equal(hasSingleNamedInstructor([UNKNOWN]), false);
  assert.equal(hasSingleNamedInstructor([]), false);
});

const SMALL_SECTIONS = [
  { id: "tufai001", name: "Fatima Tufail" },
  { id: "Unknown Instructor", name: "Unknown Instructor" },
];

test("an instructor with only small sections of a class has a notice by name", () => {
  ["Tufail", "Fatima Tufail", "Nobody,Fatima Tufail"].forEach((filter) =>
    assert.deepEqual(smallInstructorNotice(SMALL_SECTIONS, filter), {
      instructor: "Fatima Tufail",
    })
  );
});

test("two instructors found by one last name are not named in the notice", () => {
  const sections = [...SMALL_SECTIONS, { id: "tufai002", name: "Omar Tufail" }];
  assert.deepEqual(smallInstructorNotice(sections, "Tufail"), {
    instructor: "this instructor",
  });
  assert.deepEqual(smallInstructorNotice(sections, "Omar Tufail"), {
    instructor: "Omar Tufail",
  });
});

test("an instructor the class does not know has no notice", () => {
  assert.equal(smallInstructorNotice(SMALL_SECTIONS, "Nobody"), null);
  assert.equal(smallInstructorNotice(SMALL_SECTIONS, "Instructor"), null);
  assert.equal(smallInstructorNotice(SMALL_SECTIONS, "all"), null);
});
