import { filterByInstructor, filterByLastName } from "./instructorFilter.mjs";

// Sections with no named instructor are filed under this placeholder.
const isUnknownInstructor = (dist) =>
  dist.professor_name === "Unknown Instructor";

/** Whether a class's totals mix named instructors with the placeholder. */
export const hasUnknownAmongNamed = (distributions) =>
  distributions.some(isUnknownInstructor) &&
  !distributions.every(isUnknownInstructor);

/**
 * Whether one named instructor taught every graded section of a class, so
 * the class totals are that instructor's card over again.
 */
export const hasSingleNamedInstructor = (distributions) =>
  distributions.length === 1 && !isUnknownInstructor(distributions[0]);

const embedClassInfo = (info) => ({
  id: info.id,
  dept_abbr: info.dept_abbr,
  course_num: info.course_num,
  class_desc: info.class_desc,
  total_students: info.total_students,
  total_grades: info.total_grades,
});

// A request may name this many instructors; a section lists a few at most.
const MAX_CO_INSTRUCTORS = 10;

const getName = (dist) => dist.professor_name;

// A section's filter lists its instructors, each by full name or by last name
// alone, separated by commas: the card is for the first of them with grades in
// this class. A name that is only part of a hyphenated last name counts when
// none of them is anyone's whole last name.
const firstInstructorWithGrades = (distributions, filter) => {
  const names = filter.split(",", MAX_CO_INSTRUCTORS);
  return (
    [filterByLastName, filterByInstructor]
      .flatMap((match) =>
        names.map((name) => match(distributions, getName, name))
      )
      .find((matches) => matches.length > 0) ?? []
  );
};

/**
 * The part of a class's data that `/class/<code>?static=<filter>` draws. The
 * "all" card shows the class totals alone. An instructor's card shows which
 * terms it covers, but not the grades of each term.
 */
export const staticEmbedData = (info, distributions, filter) => ({
  ...embedClassInfo(info),
  distributions:
    filter === "all"
      ? []
      : firstInstructorWithGrades(distributions, filter).map((dist) => ({
          ...dist,
          terms: dist.terms.map(({ term }) => ({ term })),
        })),
});
