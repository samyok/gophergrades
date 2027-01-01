// The database stores a class code as an upper-case department and a number
// that starts at the first digit, e.g. CSCI and 1133.
export const toClassCodeParams = (classCode) => {
  const [, dept, number] = classCode
    .replace(/ /g, "")
    .toUpperCase()
    .match(/^(\D*)(.*)$/s);
  return { $class_dept: dept, $class_number: number };
};

// A class that only ran in sections with fewer than ten students is stored
// with no students: it has a page and is found by search, and nothing else
// that shows grades lists it.
export const CLASS_HAS_GRADES_SQL = "total_students > 0";

export const CLASS_CODE_MATCHES_SQL = `classdistribution.dept_abbr = $class_dept AND classdistribution.course_num = $class_number`;

// Correlated on the class row, so only that class's tags are read; a class
// with no tags gets '[]'.
export const CLASS_LIBEDS_SQL = `
  SELECT json_group_array(json_object('name', l.name, 'id', lat.left_id))
  FROM libedAssociationTable lat
           LEFT JOIN libEd l ON lat.left_id = l.id
  WHERE lat.right_id = classdistribution.id`;
