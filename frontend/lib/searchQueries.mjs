import { DEPARTMENT_HAS_CLASSES_SQL } from "./departmentQueries.mjs";

// A department's name is matched with the spaces as typed, so that
// "computer science" finds Computer Science. Its code is matched with them
// removed, like the class and instructor searches.
// Both sides use single spaces: "English:  Literature" is stored with two.
// Only 10 are shown, so exact matches come first, then those that start with
// the search.
export const DEPARTMENT_SEARCH_SQL = `
      SELECT *
      FROM departmentdistribution
      WHERE 
        ${DEPARTMENT_HAS_CLASSES_SQL} AND
        (
          REPLACE(dept_name, '  ', ' ') LIKE $name_search ESCAPE $escape
          OR dept_abbr LIKE $search ESCAPE $escape
        ) AND
        campus == "UMNTC"
      ORDER BY
        (
          dept_abbr = $typed COLLATE NOCASE
          OR REPLACE(dept_name, '  ', ' ') = $typed_name COLLATE NOCASE
        ) DESC,
        (
          INSTR(UPPER(dept_abbr), UPPER($typed)) = 1
          OR INSTR(UPPER(REPLACE(dept_name, '  ', ' ')), UPPER($typed_name)) = 1
        ) DESC,
        dept_abbr
      LIMIT 10`;

// Exact matches come first here too, then names with any word that starts with
// the search, so that "kim" finds Suyon Kim as well as Kimberly Byrd. Each half
// of a hyphenated name is a word.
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
      ORDER BY
        REPLACE(name, ' ', '') = $typed COLLATE NOCASE DESC,
        INSTR(
          ' ' || REPLACE(UPPER(name), '-', ' '),
          ' ' || REPLACE(UPPER($typed_name), '-', ' ')
        ) > 0 DESC,
        RMP_score DESC
      LIMIT 10`;

export const withSingleSpaces = (text) => text.trim().replace(/ +/g, " ");
