import assert from "node:assert/strict";
import { test } from "node:test";
import { disabledPages } from "./disabledPages.mjs";
import {
  classUrl,
  deptUrl,
  isDisabledUrl,
  profUrl,
  sitemapXml,
} from "./sitemapUrls.mjs";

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

test("sitemapXml lists each URL with its change frequency, escaped", () => {
  assert.equal(
    sitemapXml([
      { url: "https://umn.lol/", changeFrequency: "monthly" },
      { url: "https://umn.lol/dept/A&B/x", changeFrequency: "yearly" },
    ]),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url>
<loc>https://umn.lol/</loc>
<changefreq>monthly</changefreq>
</url>
<url>
<loc>https://umn.lol/dept/A&amp;B/x</loc>
<changefreq>yearly</changefreq>
</url>
</urlset>
`
  );
});
