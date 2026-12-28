import { sumGrades } from "../../../../lib/gpa.mjs";
import { isInstructorId } from "../../../../lib/instructorId.mjs";
import { previewImageHandler } from "../../../../lib/previewImage";

export const config = {
  runtime: "edge",
};

export default previewImageHandler({
  param: "profCode",
  kind: "prof",
  isId: isInstructorId,
  notFound: "Professor not found",
  describe: (profData) => ({
    title: profData.name,
    grades: sumGrades(profData.distributions.map((dist) => dist.grades)),
  }),
});
