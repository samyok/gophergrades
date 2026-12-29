import { disabledPages } from "./disabledPages.mjs";

const BASE_URL = "https://umn.lol";

/** @param {{ toString: () => string }} id */
const cleanPrimaryID = (id) => {
  return id?.toString().replaceAll(" ", "") ?? "undefined!";
};

/**
 * @param {{
 *   dept_abbr: { toString: () => string },
 *   course_num: { toString: () => string },
 * }} course
 */
export const classUrl = (course) =>
  `${BASE_URL}/class/${cleanPrimaryID(course.dept_abbr)}${cleanPrimaryID(
    course.course_num
  )}`;

/** @param {{ id: { toString: () => string } }} prof */
export const profUrl = (prof) => `${BASE_URL}/inst/${cleanPrimaryID(prof.id)}`;

/** @param {{ dept_abbr: { toString: () => string } }} dept */
export const deptUrl = (dept) =>
  `${BASE_URL}/dept/${cleanPrimaryID(dept.dept_abbr)}`;

/** @param {string} url */
export const isDisabledUrl = (url) =>
  disabledPages.some(
    (page) =>
      url === `${BASE_URL}${page}` || url.startsWith(`${BASE_URL}${page}/`)
  );

/**
 * Every page the sitemap lists: the hand-written pages, then one page per
 * class, instructor and department.
 *
 * @param {{
 *   courses: Parameters<typeof classUrl>[0][],
 *   profs: Parameters<typeof profUrl>[0][],
 *   depts: Parameters<typeof deptUrl>[0][],
 * }} codes
 */
export const sitemapEntries = ({ courses, profs, depts }) =>
  [
    { url: `${BASE_URL}/`, changeFrequency: "monthly" },
    ...[
      `${BASE_URL}/extension`,
      `${BASE_URL}/privacy`,
      ...courses.map(classUrl),
      ...profs.map(profUrl),
      ...depts.map(deptUrl),
    ].map((url) => ({ url, changeFrequency: "yearly" })),
  ].filter(({ url }) => !isDisabledUrl(url));

const XML_ENTITIES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** @param {string} text */
const escapeXml = (text) => text.replace(/[&<>"']/g, (c) => XML_ENTITIES[c]);

/** @param {{ url: string, changeFrequency: string }[]} entries */
export const sitemapXml = (entries) =>
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.flatMap(({ url, changeFrequency }) => [
      "<url>",
      `<loc>${escapeXml(url)}</loc>`,
      `<changefreq>${changeFrequency}</changefreq>`,
      "</url>",
    ]),
    "</urlset>",
    "",
  ].join("\n");
