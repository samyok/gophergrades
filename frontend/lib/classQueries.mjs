// The database stores class codes in upper case with no space, e.g. CSCI1133.
export const toClassCode = (classCode) =>
  classCode.replace(/ /g, "").toUpperCase();

export const CLASS_CODE_MATCHES_SQL = `classdistribution.dept_abbr || course_num = $class_code`;

// Correlated on the class row, so only that class's tags are read; a class
// with no tags gets '[]'.
export const CLASS_LIBEDS_SQL = `
  SELECT json_group_array(json_object('name', l.name, 'id', lat.left_id))
  FROM libedAssociationTable lat
           LEFT JOIN libEd l ON lat.left_id = l.id
  WHERE lat.right_id = classdistribution.id`;
