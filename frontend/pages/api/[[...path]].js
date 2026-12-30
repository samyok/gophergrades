// An optional catch-all has the lowest priority, so this answers /api and
// every path under it that no other route file serves. Without it Next.js
// falls through to the HTML 404 page, which an API client cannot parse.
export default (req, res) => {
  res.status(404).json({ success: false, error: "Not found" });
};
