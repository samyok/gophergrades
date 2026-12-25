// Lines the catalog stores when a class has no description of its own.
const PLACEHOLDER_LINE =
  /^(?:\(no description\)|no description available\.?|tbd|to be determined|not published in catalog\.?)$/i;

// The catalog description to show, without a leading placeholder line.
export const catalogDescription = (onestopDesc) => {
  const text = (onestopDesc ?? "").trim();
  const lineEnd = text.indexOf("\n");
  const firstLine = lineEnd === -1 ? text : text.slice(0, lineEnd);
  if (!PLACEHOLDER_LINE.test(firstLine.trim())) return text;
  return lineEnd === -1 ? "" : text.slice(lineEnd).trim();
};
