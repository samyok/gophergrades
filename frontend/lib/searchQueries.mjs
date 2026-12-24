// Results are capped at 10, so the closest matches have to come first: text
// that is exactly what was typed, then text that starts with it, then the rest.
const matchRank = (column, typed) => `
        CASE
          WHEN ${column} = ${typed} COLLATE NOCASE THEN 0
          WHEN INSTR(UPPER(${column}), UPPER(${typed})) = 1 THEN 1
          ELSE 2
        END`;

// A department's name is matched with the spaces as typed, so that
// "computer science" finds Computer Science. Its code is matched with them
// removed, like the class and instructor searches.
// Both sides use single spaces: "English:  Literature" is stored with two.
export const DEPARTMENT_SEARCH_SQL = `
      SELECT *
      FROM departmentdistribution
      WHERE 
        (
          REPLACE(dept_name, '  ', ' ') LIKE $name_search ESCAPE $escape
          OR dept_abbr LIKE $search ESCAPE $escape
        ) AND
        campus == "UMNTC"
      ORDER BY MIN(${matchRank("dept_abbr", "$typed")},${matchRank(
  "REPLACE(dept_name, '  ', ' ')",
  "$typed_name"
)}
      ), dept_abbr
      LIMIT 10`;

export const INSTRUCTOR_SEARCH_SQL = `
      SELECT *
      FROM professor
      WHERE
        REPLACE(name, ' ', '') LIKE $search ESCAPE $escape AND
        EXISTS (
          SELECT 1
          FROM distribution d, classdistribution c
          WHERE d.professor_id = professor.id AND d.class_id = c.id AND c.campus == "UMNTC"
        )
      ORDER BY ${matchRank("REPLACE(name, ' ', '')", "$typed")}, RMP_score DESC
      LIMIT 10`;

export const withSingleSpaces = (text) => text.trim().replace(/ +/g, " ");
