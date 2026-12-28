import { sumGrades } from "../../../../lib/gpa.mjs";
import { previewImageHandler } from "../../../../lib/previewImage";
import { isDeptCode } from "../../../../lib/previewIds.mjs";

export const config = {
  runtime: "edge",
};

export default previewImageHandler({
  param: "deptCode",
  kind: "dept",
  isId: isDeptCode,
  notFound: "Department not found",
  describe: (deptData) => ({
    title: `${deptData.dept_abbr}: ${deptData.dept_name}`,
    grades: sumGrades(deptData.distributions.map((dist) => dist.total_grades)),
  }),
});
