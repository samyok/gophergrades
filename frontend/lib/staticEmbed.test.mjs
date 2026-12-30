import assert from "node:assert/strict";
import { test } from "node:test";
import { hasUnknownAmongNamed, staticEmbedData } from "./staticEmbed.mjs";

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
  const thornton = { ...THORNTON, terms: [{ term: 1233 }] };
  const embed = (filter) =>
    staticEmbedData(INFO, [SMITH, THORNTON, UNKNOWN], filter).distributions;

  assert.deepEqual(embed("Newcomer,Smith"), [smith]);
  assert.deepEqual(embed("Smith,Newcomer"), [smith]);
  assert.deepEqual(embed("Thornton,Smith"), [thornton]);
  assert.deepEqual(embed("Newcomer,Stranger"), []);
});
