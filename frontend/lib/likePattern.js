export const LIKE_ESCAPE = "\\";

/**
 * Builds a "contains" pattern for `LIKE ? ESCAPE LIKE_ESCAPE` in which
 * the wildcards `%` and `_` in the user's text only match themselves.
 */
export const toContainsPattern = (text) =>
  `%${text.replace(/[\\%_]/g, (char) => LIKE_ESCAPE + char)}%`;
