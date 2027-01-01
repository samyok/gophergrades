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

// The rows of each person. A person is an x500, under whichever spellings the
// registrar used, or a name where it gave no x500. A term listed without an
// x500 belongs to the one x500 this class has under that name, when there is
// exactly one.
const peopleOf = (rows) => {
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
  return people;
};

const newestFirst = (rows) => [...rows].sort((a, b) => b.term - a.term);

const toTerm = ({ term, sections, students }) => ({ term, sections, students });

// One entry per person with their terms newest first. The entry takes the name
// of the newest term and the page of the newest term that has one. Whoever
// taught most recently comes first, then by name; the sections without a
// named instructor come last.
export const groupSmallSections = (rows) =>
  [...peopleOf(rows).entries()]
    .map(([person, personRows]) => {
      const terms = newestFirst(personRows);
      return {
        id: person,
        name: terms[0].instructor,
        href: terms.map(instructorHref).find(Boolean) ?? null,
        terms: terms.map(toTerm),
      };
    })
    .sort(
      (a, b) =>
        (a.name === UNKNOWN_INSTRUCTOR) - (b.name === UNKNOWN_INSTRUCTOR) ||
        b.terms[0].term - a.terms[0].term ||
        a.name.localeCompare(b.name)
    );

// Every small-section row of the classes an instructor taught only in small
// sections: a class that is also one of their cards is left to its card. The
// rows of the others who taught the class come along so that the instructor's
// terms can be told apart as they are on the class's page.
export const INSTRUCTOR_SMALL_CLASSES_SQL = `
      SELECT c.id, c.dept_abbr, c.course_num, c.class_desc,
             s.term, s.sections, s.students,
             COALESCE(professor.name, s.instructor) AS instructor, s.x500,
             s.professor_id
      FROM smallsectionterm s
               JOIN classdistribution c ON c.id = s.class_id
               LEFT JOIN professor ON professor.id = s.professor_id
      WHERE c.campus == "${TWIN_CITIES}"
        AND s.class_id IN (
          SELECT class_id FROM smallsectionterm
          WHERE professor_id = $instructor_id
        )
        AND NOT EXISTS (
          SELECT 1
          FROM distribution d
          WHERE d.professor_id = $instructor_id AND d.class_id = s.class_id
        )`;

// One entry per class with the instructor's terms newest first: the terms the
// class's page lists under the same person. The class taught most recently
// comes first, then by class code.
export const groupSmallClasses = (rows, instructorId) => {
  const classes = new Map();
  rows.forEach((row) => {
    if (!classes.has(row.id)) classes.set(row.id, []);
    classes.get(row.id).push(row);
  });
  return [...classes.values()]
    .map((classRows) => {
      const [{ id, dept_abbr: dept, course_num: num, class_desc: desc }] =
        classRows;
      const own = [...peopleOf(classRows).values()].find((personRows) =>
        personRows.some((row) => row.professor_id === instructorId)
      );
      return {
        id,
        name: `${dept} ${num}: ${desc}`,
        href: `/class/${dept}${num}`,
        terms: newestFirst(own).map(toTerm),
      };
    })
    .sort(
      (a, b) =>
        b.terms[0].term - a.terms[0].term || a.name.localeCompare(b.name)
    );
};
