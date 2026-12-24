import { isBlankSearch } from "../../lib/blankSearch";
import { getSearch } from "../../lib/db";

export default async function handler(req, res) {
  // Next.js parses a repeated parameter (?q=a&q=b) into an array
  const q = Array.isArray(req.query.q) ? req.query.q[0] : req.query.q;

  if (!q || isBlankSearch(q)) {
    res
      .status(400)
      .json({ success: false, error: "Missing query (q) in query string" });
    return;
  }

  res.json({ success: true, data: await getSearch(q) });
}
