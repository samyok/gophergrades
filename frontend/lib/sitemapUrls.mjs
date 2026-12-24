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
