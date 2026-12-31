import { getGradedClassInfo } from "../../../../lib/db";
import { classImageTitle } from "../../../../lib/classImageTitle";
import { previewImageHandler } from "../../../../lib/previewImage";
import { isClassCode } from "../../../../lib/previewIds.mjs";

export default previewImageHandler({
  param: "classCode",
  isId: isClassCode,
  load: async (classCode) => (await getGradedClassInfo(classCode))[0] ?? null,
  notFound: "Class not found",
  describe: (classData) => ({
    title: classImageTitle(classData),
    // long descriptions would wrap onto a third line and crowd the chart
    titleFontSize: classData.class_desc.length > 45 ? 48 : 65,
    grades: classData.total_grades,
  }),
});
