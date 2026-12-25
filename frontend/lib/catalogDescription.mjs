// Lines the catalog stores when a class has no description of its own.
const PLACEHOLDER_LINE =
  /^(?:no description available\.?|tbd|to be determined|not published in catalog\.?)$/i;

// The parenthesised placeholder is unambiguous, so it also goes when the
// prereq text follows it on the same line.
const LEADING_PLACEHOLDER = /^\(no description\)\s*/i;

// The catalog description to show, without a leading placeholder.
export const catalogDescription = (onestopDesc) => {
  const text = (onestopDesc ?? "").trim().replace(LEADING_PLACEHOLDER, "");
  const lineEnd = text.indexOf("\n");
  const firstLine = lineEnd === -1 ? text : text.slice(0, lineEnd);
  if (!PLACEHOLDER_LINE.test(firstLine.trim())) return text;
  return lineEnd === -1 ? "" : text.slice(lineEnd).trim();
};
