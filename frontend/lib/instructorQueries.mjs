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
