import { classImageTitle } from "../../../../lib/classImageTitle";
import { previewImageHandler } from "../../../../lib/previewImage";
import { isClassCode } from "../../../../lib/previewIds.mjs";

export const config = {
  runtime: "edge",
};

export default previewImageHandler({
  param: "classCode",
  kind: "class",
  isId: isClassCode,
  notFound: "Class not found",
  describe: (classData) => ({
    title: classImageTitle(classData),
    // long descriptions would wrap onto a third line and crowd the chart
    titleFontSize: classData.class_desc.length > 45 ? 48 : 65,
    grades: classData.total_grades,
    students: classData.total_students,
  }),
});
