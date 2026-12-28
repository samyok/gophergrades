import assert from "node:assert/strict";
import { test } from "node:test";
import { disabledPages } from "./disabledPages.mjs";
import {
  classUrl,
  deptUrl,
  isDisabledUrl,
  profUrl,
  sitemapEntries,
  sitemapXml,
} from "./sitemapUrls.mjs";

test("classUrl is the bare class page, without whitespace", () => {
  assert.equal(
    classUrl({
      dept_abbr: "CMGT",
      course_num: "4196",
      class_desc: "Construction Management Internship",
    }),
    "https://umn.lol/class/CMGT4196"
  );
});

test("profUrl and deptUrl are bare pages without whitespace", () => {
  assert.equal(
    profUrl({ id: 1234, name: "Goldy Gopher" }),
    "https://umn.lol/inst/1234"
  );
  assert.equal(
    deptUrl({ dept_abbr: "CSCI", dept_name: "Computer Science" }),
    "https://umn.lol/dept/CSCI"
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

test("sitemapEntries lists the home, extension and privacy pages before the data pages", () => {
  const [page] = disabledPages;

  assert.deepEqual(
    sitemapEntries({
      courses: [{ dept_abbr: "CSCI", course_num: "2021" }],
      profs: [{ id: 1234 }, { id: page.replace("/inst/", "") }],
      depts: [{ dept_abbr: "CSCI" }],
    }),
    [
      { url: "https://umn.lol/", changeFrequency: "monthly" },
      { url: "https://umn.lol/extension", changeFrequency: "yearly" },
      { url: "https://umn.lol/privacy", changeFrequency: "yearly" },
      { url: "https://umn.lol/class/CSCI2021", changeFrequency: "yearly" },
      { url: "https://umn.lol/inst/1234", changeFrequency: "yearly" },
      { url: "https://umn.lol/dept/CSCI", changeFrequency: "yearly" },
    ]
  );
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
