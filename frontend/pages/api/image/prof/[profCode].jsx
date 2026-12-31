import { getInstructorClassCards, getInstructorInfo } from "../../../../lib/db";
import { sumGrades } from "../../../../lib/gpa.mjs";
import { isInstructorId } from "../../../../lib/instructorId.mjs";
import { previewImageHandler } from "../../../../lib/previewImage";

export default previewImageHandler({
  param: "profCode",
  isId: isInstructorId,
  load: async (instructorId) => {
    const [info] = await getInstructorInfo(instructorId);
    if (!info) return null;

    return {
      ...info,
      distributions: await getInstructorClassCards(instructorId),
    };
  },
  notFound: "Professor not found",
  describe: (profData) => ({
    title: profData.name,
    grades: sumGrades(profData.distributions.map((dist) => dist.grades)),
  }),
});
