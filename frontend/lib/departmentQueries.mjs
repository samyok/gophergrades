// A department's page is its classes, so one without any has no page.
// The class table has no index on department, so it is read once per query
// instead of once per department.
export const DEPARTMENT_HAS_CLASSES_SQL = `dept_abbr IN (
          SELECT dept_abbr
          FROM classdistribution
          WHERE campus == "UMNTC"
        )`;

export const EVERY_DEPARTMENT_SQL = `
      SELECT dept_abbr, dept_name
      FROM departmentdistribution
      WHERE campus == "UMNTC"
        AND ${DEPARTMENT_HAS_CLASSES_SQL}`;

export const DEPARTMENT_INFO_SQL = `
      SELECT *
      FROM departmentdistribution
      WHERE dept_abbr = $dept_code
        AND campus == "UMNTC"
        AND ${DEPARTMENT_HAS_CLASSES_SQL}`;
