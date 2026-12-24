// The database stores class codes in upper case with no space, e.g. CSCI1133.
export const toClassCode = (classCode) =>
  classCode.replace(/ /g, "").toUpperCase();

export const CLASS_CODE_MATCHES_SQL = `classdistribution.dept_abbr || course_num = $class_code`;
