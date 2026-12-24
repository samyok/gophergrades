import assert from "node:assert/strict";
import { test } from "node:test";
import { disabledPages } from "./disabledPages.mjs";
import { classUrl, deptUrl, isDisabledUrl, profUrl } from "./sitemapUrls.mjs";

test("classUrl joins department and course number without whitespace", () => {
  assert.equal(
    classUrl({
      dept_abbr: "CMGT",
      course_num: "4196",
      class_desc: "Construction Management Internship",
    }),
    "https://umn.lol/class/CMGT4196/construction-management-internship"
  );
});

test("profUrl and deptUrl contain no whitespace", () => {
  assert.equal(
    profUrl({ id: 1234, name: "Goldy Gopher" }),
    "https://umn.lol/inst/1234/goldy-gopher"
  );
  assert.equal(
    deptUrl({ dept_abbr: "CSCI", dept_name: "Computer Science" }),
    "https://umn.lol/dept/CSCI/computer-science"
  );
});

test("isDisabledUrl matches only the disabled pages", () => {
  const [page] = disabledPages;

  const urls = [
    "https://umn.lol/",
    `https://umn.lol${page}`,
    `https://umn.lol${page}/unknown-instructor`,
    `https://umn.lol${page}0/goldy-gopher`,
    "https://umn.lol/class/CSCI2021/machine-architecture-and-organization",
  ];

  assert.deepEqual(urls.filter(isDisabledUrl), [
    `https://umn.lol${page}`,
    `https://umn.lol${page}/unknown-instructor`,
  ]);
});
