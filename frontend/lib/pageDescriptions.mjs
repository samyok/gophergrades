const count = (n, singular, plural = `${singular}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? singular : plural}`;

export const classDescription = ({
  dept_abbr: deptAbbr,
  course_num: courseNum,
  class_desc: classDesc,
  total_students: students,
}) =>
  `Grade distributions for ${deptAbbr} ${courseNum}: ${classDesc} at the University of Minnesota, by instructor, from ${count(
    students,
    "student"
  )}.`;

export const instructorDescription = ({ name, classes, students }) =>
  `Grade distributions for ${name} at the University of Minnesota: ${count(
    classes,
    "class",
    "classes"
  )} and ${count(students, "student")}.`;

export const departmentDescription = ({
  dept_abbr: deptAbbr,
  dept_name: deptName,
  classes,
}) =>
  `Grade distributions for ${count(
    classes,
    "class",
    "classes"
  )} in ${deptName} (${deptAbbr}) at the University of Minnesota.`;
