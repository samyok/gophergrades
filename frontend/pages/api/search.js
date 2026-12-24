import { getSearch } from "../../lib/db";

export default async function handler(req, res) {
  const { q } = req.query;

  // Next.js parses a repeated parameter (?q=a&q=b) into an array
  if (Array.isArray(q)) {
    res.status(400).json({
      success: false,
      error: "Query (q) must appear only once in query string",
    });
    return;
  }

  if (!q?.trim()) {
    res
      .status(400)
      .json({ success: false, error: "Missing query (q) in query string" });
    return;
  }

  res.json({ success: true, data: await getSearch(q) });
}
