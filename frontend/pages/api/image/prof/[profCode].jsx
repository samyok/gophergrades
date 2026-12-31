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
    // Summed largest class first, as the instructor page does, so a tie for
    // the most common grade resolves to the same grade in both.
    grades: sumGrades(
      [...profData.distributions]
        .sort((a, b) => b.students - a.students)
        .map((dist) => dist.grades)
    ),
  }),
});
