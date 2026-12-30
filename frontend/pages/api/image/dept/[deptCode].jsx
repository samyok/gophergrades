import { getClassDistribtionsInDept, getDeptInfo } from "../../../../lib/db";
import { sumGrades } from "../../../../lib/gpa.mjs";
import { previewImageHandler } from "../../../../lib/previewImage";
import { isDeptCode } from "../../../../lib/previewIds.mjs";

export default previewImageHandler({
  param: "deptCode",
  isId: isDeptCode,
  load: async (deptCode) => {
    const [info] = await getDeptInfo(deptCode);
    if (!info) return null;

    return {
      ...info,
      distributions: await getClassDistribtionsInDept(deptCode),
    };
  },
  notFound: "Department not found",
  describe: (deptData) => ({
    title: `${deptData.dept_abbr}: ${deptData.dept_name}`,
    grades: sumGrades(deptData.distributions.map((dist) => dist.total_grades)),
  }),
});
