import { TWIN_CITIES } from "./campus.mjs";

// The site only shows Twin Cities classes, so an instructor who never taught
// one has no page.
export const TWIN_CITIES_CLASSES_TAUGHT = `
        FROM distribution d, classdistribution c
        WHERE d.class_id = c.id AND c.campus == "${TWIN_CITIES}"`;

export const EVERY_INSTRUCTOR_SQL = `
      SELECT id, name
      FROM professor
      WHERE id IN (
        SELECT d.professor_id${TWIN_CITIES_CLASSES_TAUGHT}
      )`;

export const INSTRUCTOR_INFO_SQL = `
      SELECT *
      FROM professor
      WHERE id = $instructor_id AND EXISTS (
        SELECT 1${TWIN_CITIES_CLASSES_TAUGHT} AND d.professor_id = professor.id
      )`;

// The instructor page draws one card per class from these columns alone, so
// the catalog descriptions and ratings that only class pages show are left out.
// The rows keep the order of the full query behind /api/prof, because tied
// grade counts resolve to whichever grade is seen first.
export const INSTRUCTOR_CLASS_CARDS_SQL = `
      SELECT c.id, c.dept_abbr, c.course_num, c.class_desc, t.students, t.term, t.grades
      FROM distribution d
               LEFT JOIN termdistribution t on d.id = t.dist_id
               LEFT JOIN classdistribution c on d.class_id = c.id
      WHERE d.professor_id = $instructor_id
        AND c.campus == "${TWIN_CITIES}"
      ORDER BY d.id, t.students, t.term`;

// The classes an instructor taught only in sections with fewer than ten
// students: the University withholds those grades, so there is no card to draw
// and the rows say only when the class ran. A class that also has a card is
// left to its card.
export const INSTRUCTOR_SMALL_CLASSES_SQL = `
      SELECT c.id, c.dept_abbr, c.course_num, c.class_desc,
             s.term, s.sections, s.students
      FROM smallsectionterm s
               JOIN classdistribution c ON c.id = s.class_id
      WHERE s.professor_id = $instructor_id
        AND c.campus == "${TWIN_CITIES}"
        AND NOT EXISTS (
          SELECT 1
          FROM distribution d
          WHERE d.professor_id = s.professor_id AND d.class_id = s.class_id
        )`;

// One entry per class with its terms newest first. The class taught most
// recently comes first, then by class code.
export const groupSmallClasses = (rows) => {
  const classes = new Map();
  rows.forEach((row) => {
    if (!classes.has(row.id)) classes.set(row.id, []);
    classes.get(row.id).push(row);
  });
  return [...classes.values()]
    .map((classRows) => {
      const [{ id, dept_abbr: dept, course_num: num, class_desc: desc }] =
        classRows;
      return {
        id,
        name: `${dept} ${num}: ${desc}`,
        href: `/class/${dept}${num}`,
        terms: classRows
          .map(({ term, sections, students }) => ({ term, sections, students }))
          .sort((a, b) => b.term - a.term),
      };
    })
    .sort(
      (a, b) =>
        b.terms[0].term - a.terms[0].term || a.name.localeCompare(b.name)
    );
};
