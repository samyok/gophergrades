import { getGradedClassInfo, getDistribution } from "../../../lib/db";
import { dataApiHandler } from "../../../lib/dataApi.mjs";

export default dataApiHandler({
  param: "classCode",
  loadInfo: getGradedClassInfo,
  loadDistributions: getDistribution,
  notFound: "Class not found",
});
