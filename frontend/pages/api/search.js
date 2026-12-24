import { isBlankSearch } from "../../lib/blankSearch";
import { getSearch } from "../../lib/db";
import { toPlainText } from "../../lib/searchQueries.mjs";

export default async function handler(req, res) {
  // Next.js parses a repeated parameter (?q=a&q=b) into an array
  const q = Array.isArray(req.query.q) ? req.query.q[0] : req.query.q;

  if (!q) {
    res
      .status(400)
      .json({ success: false, error: "Missing query (q) in query string" });
    return;
  }

  // A lone accent is nothing to search for once accents are ignored
  if (isBlankSearch(toPlainText(q))) {
    res.json({
      success: true,
      data: { departments: [], classes: [], professors: [] },
    });
    return;
  }

  res.json({ success: true, data: await getSearch(q) });
}
