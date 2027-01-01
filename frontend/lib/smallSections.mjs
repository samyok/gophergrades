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
// Where the class has two x500s under one name, first_term and last_term are
// the first and last term the row's x500 has a small section in, across
// every class. Only those x500s are looked up, as the table has no index on x500.
export const SMALL_SECTIONS_SQL = `
      WITH section AS (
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
          ${CLASS_CODE_MATCHES_SQL}
      )
      SELECT section.*, span.first_term, span.last_term
      FROM section
               LEFT JOIN (
                 SELECT x500, MIN(term) AS first_term, MAX(term) AS last_term
                 FROM smallsectionterm
                 WHERE x500 IN (
                   SELECT a.x500
                   FROM section a
                            JOIN section b ON b.instructor = a.instructor AND b.x500 <> a.x500
                 )
                 GROUP BY x500
               ) span ON span.x500 = section.x500`;

const UNKNOWN_INSTRUCTOR = "Unknown Instructor";

const instructorHref = ({ professor_id: id, has_page: hasPage }) => {
  const href = `/inst/${id}`;
  return hasPage && !disabledPages.includes(href) ? href : null;
};

// A year of terms: 1243 is spring 2024 and 1253 spring 2025.
const YEAR = 10;

// The registrar gives a person a new x500 now and then: the old one stops
// everywhere and the new one starts under the same name. So the x500s this
// class has under one name are one person when each last had a small section,
// in any class, before the next first had one and no more than a year before.
// Any other x500s that share a name stay the separate people they may be.
const peopleByX500 = (rows) => {
  const spansByName = new Map();
  rows.forEach(({ instructor, x500, first_term: first, last_term: last }) => {
    if (!x500) return;
    if (!spansByName.has(instructor)) spansByName.set(instructor, new Map());
    spansByName.get(instructor).set(x500, { x500, first, last });
  });
  const people = new Map();
  spansByName.forEach((spansByX500) => {
    const spans = [...spansByX500.values()].sort((a, b) => a.first - b.first);
    const renamed =
      spans.length > 1 &&
      spans.every(
        ({ first }, i) =>
          i === 0 ||
          (first > spans[i - 1].last && first - spans[i - 1].last <= YEAR)
      );
    spans.forEach(({ x500 }) => {
      if (renamed) people.set(x500, spans[spans.length - 1].x500);
      else if (!people.has(x500)) people.set(x500, x500);
    });
  });
  return people;
};

// One entry per person with their terms newest first. A person is an x500,
// under whichever spellings the registrar used, with the x500s it had before
// a rename, or a name where it gave no x500. A term listed without an x500
// belongs to the one person this class has under that name, when there is
// exactly one. The entry takes the name of the newest term and the page of the
// newest term that has one. Whoever taught most recently comes first, then by
// name; the sections without a named instructor come last.
export const groupSmallSections = (rows) => {
  const personOfX500 = peopleByX500(rows);
  const peopleByName = new Map();
  rows.forEach(({ instructor, x500 }) => {
    if (!x500) return;
    if (!peopleByName.has(instructor)) peopleByName.set(instructor, new Set());
    peopleByName.get(instructor).add(personOfX500.get(x500));
  });
  const personOf = ({ instructor, x500 }) => {
    if (x500) return personOfX500.get(x500);
    const named = peopleByName.get(instructor);
    return named?.size === 1 ? [...named][0] : instructor;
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
