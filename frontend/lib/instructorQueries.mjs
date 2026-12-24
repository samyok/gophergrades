// The site only shows Twin Cities classes, so an instructor who never taught
// one has no page.
const TWIN_CITIES_CLASSES_TAUGHT = `
        FROM distribution d, classdistribution c
        WHERE d.class_id = c.id AND c.campus == "UMNTC"`;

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
