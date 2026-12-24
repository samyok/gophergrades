const BASE_URL = "https://umn.lol";

type Stringable = { toString: () => string };

const cleanPrimaryID = (id: Stringable) => {
  return id?.toString().replaceAll(" ", "") ?? "undefined!";
};

const cleanDescription = (desc: string) => {
  return (
    desc?.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase() ?? "undefined part two!"
  );
};

export const classUrl = (course: {
  dept_abbr: Stringable;
  course_num: Stringable;
  class_desc: string;
}): string =>
  `${BASE_URL}/class/${cleanPrimaryID(course.dept_abbr)}${cleanPrimaryID(
    course.course_num
  )}/${cleanDescription(course.class_desc)}`;

export const profUrl = (prof: { id: Stringable; name: string }): string =>
  `${BASE_URL}/inst/${cleanPrimaryID(prof.id)}/${cleanDescription(prof.name)}`;

export const deptUrl = (dept: {
  dept_abbr: Stringable;
  dept_name: string;
}): string =>
  `${BASE_URL}/dept/${cleanPrimaryID(dept.dept_abbr)}/${cleanDescription(
    dept.dept_name
  )}`;
