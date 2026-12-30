import { getClassInfo, getDistribution } from "../../../lib/db";
import { DATA_CACHE_CONTROL } from "../../../lib/cacheControl.mjs";
import { withJsonErrors } from "../../../lib/apiErrors.mjs";

async function handler(req, res) {
  const { classCode } = req.query;

  const info = await getClassInfo(classCode);

  if (info.length === 0) {
    res.status(404).json({ success: false, error: "Class not found" });
    return;
  }

  const distributions = await getDistribution(classCode);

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
