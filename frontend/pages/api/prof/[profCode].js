import { getInstructorClasses, getInstructorInfo } from "../../../lib/db";
import { dataApiHandler } from "../../../lib/dataApi.mjs";
import { isInstructorId } from "../../../lib/instructorId.mjs";

export default dataApiHandler({
  param: "profCode",
  loadInfo: async (profCode) =>
    isInstructorId(profCode) ? getInstructorInfo(profCode) : [],
  loadDistributions: getInstructorClasses,
  notFound: "Professor not found",
});
