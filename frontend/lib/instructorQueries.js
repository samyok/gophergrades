// The site only shows Twin Cities classes, so an instructor who never taught
// one has no page.
const TEACHES_AT_TWIN_CITIES = `
      id IN (
        SELECT d.professor_id
        FROM distribution d, classdistribution c
        WHERE d.class_id = c.id AND c.campus == "UMNTC"
      )`;

export const EVERY_INSTRUCTOR_SQL = `
      SELECT id, name
      FROM professor
      WHERE ${TEACHES_AT_TWIN_CITIES}`;

export const INSTRUCTOR_INFO_SQL = `
      SELECT *
      FROM professor
      WHERE id = $instructor_id AND ${TEACHES_AT_TWIN_CITIES}`;
