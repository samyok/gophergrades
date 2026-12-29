import { filterByInstructor } from "./instructorFilter.mjs";

// Sections with no named instructor are filed under this placeholder.
export const isUnknownInstructor = (dist) =>
  dist.professor_name === "Unknown Instructor";

const embedClassInfo = (info) => ({
  id: info.id,
  dept_abbr: info.dept_abbr,
  course_num: info.course_num,
  class_desc: info.class_desc,
  total_students: info.total_students,
  total_grades: info.total_grades,
});

/**
 * The part of a class's data that `/class/<code>?static=<filter>` draws. The
 * "all" card shows the class totals and only needs to know whether they include
 * an unknown instructor. An instructor's card shows which terms it covers, but
 * not the grades of each term.
 */
export const staticEmbedData = (info, distributions, filter) => ({
  ...embedClassInfo(info),
  distributions:
    filter === "all"
      ? distributions
          .filter(isUnknownInstructor)
          .map((dist) => ({ professor_name: dist.professor_name }))
      : filterByInstructor(
          distributions,
          (dist) => dist.professor_name,
          filter
        ).map((dist) => ({
          ...dist,
          terms: dist.terms.map(({ term }) => ({ term })),
        })),
});
