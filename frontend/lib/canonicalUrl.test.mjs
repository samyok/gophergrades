import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canonicalUrl,
  classPath,
  deptPath,
  profPath,
} from "./canonicalUrl.mjs";

test("a class, instructor and department page each get the URL the sitemap lists", () => {
  assert.equal(
    canonicalUrl(
      classPath({
        dept_abbr: "CMGT",
        course_num: "4196",
        class_desc: "Construction Management Internship",
      })
    ),
    "https://umn.lol/class/CMGT4196/construction-management-internship"
  );
  assert.equal(
    canonicalUrl(profPath({ id: 1234, name: "Goldy Gopher" })),
    "https://umn.lol/inst/1234/goldy-gopher"
  );
  assert.equal(
    canonicalUrl(
      deptPath({ dept_abbr: "CSCI", dept_name: "Computer Science" })
    ),
    "https://umn.lol/dept/CSCI/computer-science"
  );
});

test("the home page keeps the site root", () => {
  assert.equal(canonicalUrl("/"), "https://umn.lol/");
});

test("query strings and fragments are not part of the canonical URL", () => {
  assert.equal(canonicalUrl("/?q=csci"), "https://umn.lol/");
  assert.equal(
    canonicalUrl("/privacy?utm_source=x#top"),
    "https://umn.lol/privacy"
  );
});
