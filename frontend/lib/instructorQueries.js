export const EVERY_INSTRUCTOR_SQL = `
      SELECT id, name
      FROM professor`;

export const INSTRUCTOR_INFO_SQL = `
      SELECT *
      FROM professor
      WHERE id = $instructor_id`;
