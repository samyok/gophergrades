import { TWIN_CITIES } from "./campus.mjs";
import { CLASS_CODE_MATCHES_SQL } from "./classQueries.mjs";
import { disabledPages } from "./disabledPages.mjs";
import { TWIN_CITIES_CLASSES_TAUGHT } from "./instructorQueries.mjs";

// The University withholds the grades of a section with fewer than ten
// students, so these rows say who taught a class in a term and nothing else.
// A row names a professor only when the registrar's graded rows show that
// professor under the same x500, so a shared name never links to another
// person's page; an instructor without such a match has no page to link to.
// The instructor reads as that professor does on their page, and as the
// registrar lists them where there is none.
export const SMALL_SECTIONS_SQL = `
      SELECT s.term, s.sections, s.students,
             COALESCE(professor.name, s.instructor) AS instructor, s.x500,
             s.professor_id,
             EXISTS (
               SELECT 1${TWIN_CITIES_CLASSES_TAUGHT} AND d.professor_id = s.professor_id
             ) AS has_page
      FROM smallsectionterm s
               JOIN classdistribution ON classdistribution.id = s.class_id
               LEFT JOIN professor ON professor.id = s.professor_id
      WHERE classdistribution.campus == "${TWIN_CITIES}" AND
        ${CLASS_CODE_MATCHES_SQL}`;

const UNKNOWN_INSTRUCTOR = "Unknown Instructor";

const instructorHref = ({ professor_id: id, has_page: hasPage }) => {
  const href = `/inst/${id}`;
  return hasPage && !disabledPages.includes(href) ? href : null;
};

// One entry per person with their terms newest first. A person is an x500,
// under whichever spellings the registrar used, or a name where it gave no
// x500. A term listed without an x500 belongs to the one x500 this class has
// under that name, when there is exactly one. The entry takes the name of the
// newest term and the page of the newest term that has one. Whoever
// taught most recently comes first, then by name; the sections without a
// named instructor come last.
export const groupSmallSections = (rows) => {
  const x500sByName = new Map();
  rows.forEach(({ instructor, x500 }) => {
    if (!x500) return;
    if (!x500sByName.has(instructor)) x500sByName.set(instructor, new Set());
    x500sByName.get(instructor).add(x500);
  });
  const personOf = ({ instructor, x500 }) => {
    if (x500) return x500;
    const x500s = x500sByName.get(instructor);
    return x500s?.size === 1 ? [...x500s][0] : instructor;
  };
  const people = new Map();
  rows.forEach((row) => {
    const person = personOf(row);
    if (!people.has(person)) people.set(person, []);
    people.get(person).push(row);
  });
  return [...people.entries()]
    .map(([person, personRows]) => {
      const newestFirst = [...personRows].sort((a, b) => b.term - a.term);
      return {
        id: person,
        name: newestFirst[0].instructor,
        href: newestFirst.map(instructorHref).find(Boolean) ?? null,
        terms: newestFirst.map(({ term, sections, students }) => ({
          term,
          sections,
          students,
        })),
      };
    })
    .sort(
      (a, b) =>
        (a.name === UNKNOWN_INSTRUCTOR) - (b.name === UNKNOWN_INSTRUCTOR) ||
        b.terms[0].term - a.terms[0].term ||
        a.name.localeCompare(b.name)
    );
};
