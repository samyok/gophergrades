import { getClassDistribtionsInDept, getDeptInfo } from "../../../lib/db";
import { dataApiHandler } from "../../../lib/dataApi.mjs";

export default dataApiHandler({
  param: "deptCode",
  loadInfo: getDeptInfo,
  loadDistributions: getClassDistribtionsInDept,
  notFound: "Department not found",
});
