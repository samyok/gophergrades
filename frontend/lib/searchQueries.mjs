import { DEPARTMENT_HAS_CLASSES_SQL } from "./departmentQueries.mjs";

// A department's name is matched with the spaces as typed, so that
// "computer science" finds Computer Science. Its code is matched with them
// removed, like the class and instructor searches.
// Both sides use single spaces: "English:  Literature" is stored with two.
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
      LIMIT 10`;

export const withSingleSpaces = (text) => text.trim().replace(/ +/g, " ");
