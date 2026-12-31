import { getClassInfo, getDistribution } from "../../../lib/db";
import { dataApiHandler } from "../../../lib/dataApi.mjs";

export default dataApiHandler({
  param: "classCode",
  loadInfo: getClassInfo,
  loadDistributions: getDistribution,
  notFound: "Class not found",
});
