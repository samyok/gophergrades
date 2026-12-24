import { getClassInfo, getDistribution } from "../../../lib/db";
import { catalogLink } from "../../../lib/catalogLink.mjs";
import { DATA_CACHE_CONTROL } from "../../../lib/cacheControl.mjs";

export default async function handler(req, res) {
  if (!req.query.classCode) {
    res
      .status(400)
      .json({ success: false, error: "Missing classCode in query string" });
    return;
  }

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
      onestop: catalogLink(info[0].onestop),
      distributions,
    },
  });
}
