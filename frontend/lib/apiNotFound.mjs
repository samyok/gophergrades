/**
 * Answers every /api path that no route file serves. Without it Next.js
 * falls through to the HTML 404 page, which an API client cannot parse.
 */
export const apiNotFound = (req, res) => {
  res.status(404).json({ success: false, error: "Not found" });
};
