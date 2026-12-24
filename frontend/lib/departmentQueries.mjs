// A department's page is its classes, so one without any has no page.
export const DEPARTMENT_HAS_CLASSES_SQL = `EXISTS (
          SELECT 1
          FROM classdistribution c
          WHERE c.dept_abbr = departmentdistribution.dept_abbr
            AND c.campus = departmentdistribution.campus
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
