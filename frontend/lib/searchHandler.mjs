import { isBlankSearch } from "./blankSearch.mjs";
import { DATA_CACHE_CONTROL } from "./cacheControl.mjs";
import { toPlainText, withoutStrayMarks } from "./searchQueries.mjs";

/**
 * The /api/search handler, given the database search to run. The answer
 * depends on nothing but the query string, which is the CDN's cache key, so
 * successful answers are cached like the other data routes; a missing query
 * or a failed search is not.
 */
export const createSearchHandler = (getSearch) => async (req, res) => {
  // Next.js parses a repeated parameter (?q=a&q=b) into an array
  const q = Array.isArray(req.query.q) ? req.query.q[0] : req.query.q;

  if (!q) {
    res
      .status(400)
      .json({ success: false, error: "Missing query (q) in query string" });
    return;
  }

  // A lone accent is nothing to search for once accents are ignored, and
  // neither is a lone stray mark
  const data = isBlankSearch(withoutStrayMarks(toPlainText(q)))
    ? { departments: [], classes: [], professors: [] }
    : await getSearch(q);

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  res.json({ success: true, data });
};
