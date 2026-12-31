import { CLASS_CODE_MATCHES_SQL } from "./classQueries.mjs";
import { disabledPages } from "./disabledPages.mjs";
import { TWIN_CITIES_CLASSES_TAUGHT } from "./instructorQueries.mjs";

// The University withholds the grades of a section with fewer than ten
// students, so these rows say who taught a class in a term and nothing else.
// An instructor who only ever taught such sections has no page to link to.
export const SMALL_SECTIONS_SQL = `
      SELECT s.term, s.sections, s.students,
             p.id AS professor_id, p.name AS professor_name,
             EXISTS (
               SELECT 1${TWIN_CITIES_CLASSES_TAUGHT} AND d.professor_id = p.id
             ) AS has_page
      FROM smallsectionterm s
               JOIN classdistribution ON classdistribution.id = s.class_id
               JOIN professor p ON p.id = s.professor_id
      WHERE classdistribution.campus == "UMNTC" AND
        ${CLASS_CODE_MATCHES_SQL}`;

const instructorHref = ({ professor_id: id, has_page: hasPage }) => {
  const href = `/inst/${id}`;
  return hasPage && !disabledPages.includes(href) ? href : null;
};

// One entry per instructor with their terms newest first. Whoever taught most
// recently comes first, then by name; the sections without a named instructor,
// stored under the instructor whose page is disabled, come last.
export const groupSmallSections = (rows) => {
  const instructors = new Map();
  rows.forEach((row) => {
    if (!instructors.has(row.professor_id)) {
      instructors.set(row.professor_id, {
        id: row.professor_id,
        name: row.professor_name,
        href: instructorHref(row),
        isUnknown: disabledPages.includes(`/inst/${row.professor_id}`),
        terms: [],
      });
    }
    instructors.get(row.professor_id).terms.push({
      term: row.term,
      sections: row.sections,
      students: row.students,
    });
  });
  return [...instructors.values()]
    .map((instructor) => ({
      ...instructor,
      terms: instructor.terms.sort((a, b) => b.term - a.term),
    }))
    .sort(
      (a, b) =>
        a.isUnknown - b.isUnknown ||
        b.terms[0].term - a.terms[0].term ||
        a.name.localeCompare(b.name)
    )
    .map(({ isUnknown, ...instructor }) => instructor);
};
