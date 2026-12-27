import { disabledPages } from "./disabledPages.mjs";

const BASE_URL = "https://umn.lol";

/** @param {{ toString: () => string }} id */
const cleanPrimaryID = (id) => {
  return id?.toString().replaceAll(" ", "") ?? "undefined!";
};

/** @param {string} desc */
const cleanDescription = (desc) => {
  return (
    desc?.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase() ?? "undefined part two!"
  );
};

/**
 * @param {{
 *   dept_abbr: { toString: () => string },
 *   course_num: { toString: () => string },
 *   class_desc: string,
 * }} course
 */
export const classUrl = (course) =>
  `${BASE_URL}/class/${cleanPrimaryID(course.dept_abbr)}${cleanPrimaryID(
    course.course_num
  )}/${cleanDescription(course.class_desc)}`;

/** @param {{ id: { toString: () => string }, name: string }} prof */
export const profUrl = (prof) =>
  `${BASE_URL}/inst/${cleanPrimaryID(prof.id)}/${cleanDescription(prof.name)}`;

/** @param {{ dept_abbr: { toString: () => string }, dept_name: string }} dept */
export const deptUrl = (dept) =>
  `${BASE_URL}/dept/${cleanPrimaryID(dept.dept_abbr)}/${cleanDescription(
    dept.dept_name
  )}`;

/** @param {string} url */
export const isDisabledUrl = (url) =>
  disabledPages.some(
    (page) =>
      url === `${BASE_URL}${page}` || url.startsWith(`${BASE_URL}${page}/`)
  );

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
