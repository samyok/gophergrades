const SITE_URL = "https://umn.lol";

const slug = (text) => text.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();

export const canonicalUrl = (path) => `${SITE_URL}${path.split(/[?#]/)[0]}`;

// These match the URLs the sitemap lists, so search engines see one address per page.
export const classPath = ({
  dept_abbr: deptAbbr,
  course_num: courseNum,
  class_desc: classDesc,
}) => `/class/${deptAbbr}${courseNum}/${slug(classDesc)}`;

export const profPath = ({ id, name }) => `/inst/${id}/${slug(name)}`;

export const deptPath = ({ dept_abbr: deptAbbr, dept_name: deptName }) =>
  `/dept/${deptAbbr}/${slug(deptName)}`;
