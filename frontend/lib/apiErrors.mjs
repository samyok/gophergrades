/**
 * Wraps an API route so a failure answers with JSON like its other errors,
 * rather than the plain text Next.js sends for a handler that throws.
 */
export const withJsonErrors = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(error);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
};
