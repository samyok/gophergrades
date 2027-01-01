import { TWIN_CITIES } from "./campus.mjs";
import { CLASS_HAS_GRADES_SQL } from "./classQueries.mjs";

// A department's page is its classes with grades, so one without any has no
// page.
// Listing every department reads the classes once per query, from the index
// that starts with campus, instead of once per department. One department's
// page only looks up that department's first class in the same index.
export const DEPARTMENT_HAS_CLASSES_SQL = `dept_abbr IN (
          SELECT dept_abbr
          FROM classdistribution
          WHERE campus == "${TWIN_CITIES}"
            AND ${CLASS_HAS_GRADES_SQL}
        )`;

export const EVERY_DEPARTMENT_SQL = `
      SELECT dept_abbr, dept_name
      FROM departmentdistribution
      WHERE campus == "${TWIN_CITIES}"
        AND ${DEPARTMENT_HAS_CLASSES_SQL}`;

// A department is also named in a search for its classes without grades, so
// one whose classes all ran without grades is found by name there.
export const EVERY_DEPARTMENT_OF_A_CLASS_SQL = `
      SELECT dept_abbr, dept_name
      FROM departmentdistribution
      WHERE campus == "${TWIN_CITIES}"
        AND dept_abbr IN (
          SELECT dept_abbr
          FROM classdistribution
          WHERE campus == "${TWIN_CITIES}"
        )`;

export const DEPARTMENT_INFO_SQL = `
      SELECT *
      FROM departmentdistribution
      WHERE dept_abbr = $dept_code
        AND campus == "${TWIN_CITIES}"
        AND EXISTS (
          SELECT 1
          FROM classdistribution
          WHERE campus == "${TWIN_CITIES}"
            AND dept_abbr = $dept_code
            AND ${CLASS_HAS_GRADES_SQL}
        )`;

// The department page draws one card per class from these columns alone, so
// the descriptions and ratings that only class pages show are left out.
export const DEPARTMENT_CLASS_CARDS_SQL = `
      SELECT id, dept_abbr, course_num, class_desc, total_students, total_grades
      FROM classdistribution
      WHERE dept_abbr = $dept_code
        AND campus == "${TWIN_CITIES}"
        AND ${CLASS_HAS_GRADES_SQL}
      ORDER BY course_num ASC`;

// The department page names these under its classes with grades, each a link
// to the class's page, so they carry no more than the link and its name.
export const DEPARTMENT_CLASSES_WITHOUT_GRADES_SQL = `
      SELECT course_num, class_desc
      FROM classdistribution
      WHERE dept_abbr = $dept_code
        AND campus == "${TWIN_CITIES}"
        AND NOT (${CLASS_HAS_GRADES_SQL})
      ORDER BY course_num ASC`;
