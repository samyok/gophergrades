import { getInstructorClasses, getInstructorInfo } from "../../../lib/db";
import { DATA_CACHE_CONTROL } from "../../../lib/cacheControl.mjs";
import { isInstructorId } from "../../../lib/instructorId.mjs";
import { withJsonErrors } from "../../../lib/apiErrors.mjs";

async function handler(req, res) {
  const { profCode } = req.query;

  const info = isInstructorId(profCode)
    ? await getInstructorInfo(profCode)
    : [];

  if (info.length === 0) {
    res.status(404).json({ success: false, error: "Professor not found" });
    return;
  }

  const distributions = await getInstructorClasses(profCode);

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  res.status(200).json({
    success: true,
    data: {
      ...info[0],
      distributions,
    },
  });
}

export default withJsonErrors(handler);
