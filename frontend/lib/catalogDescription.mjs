// Lines the catalog stores when a class has no description of its own.
const PLACEHOLDER_LINE =
  /^(?:no description available\.?|tbd|to be determined|not published in catalog\.?|x)$/i;

// The parenthesised placeholder is unambiguous, so it also goes when the
// prereq text follows it on the same line.
const LEADING_PLACEHOLDER = /^\(no description\)\s*/i;

// Lowercase lines that stand on their own: "prereq: ...", "repeatable: ...",
// "graduate prerequisite: ...".
const LABEL_LINE = /^(?:[a-z]+ )?(?:pre-?req[a-z]*|repeatable)(?: [a-z]+)?:/;

// Which lines belong to a list: those after a label line or a line ending in
// a colon, up to the next blank line.
const listLines = (lines) => {
  let inList = false;
  return lines.map((line) => {
    const listed = inList;
    if (line === "") inList = false;
    else if (line.endsWith(":") || LABEL_LINE.test(line)) inList = true;
    return listed;
  });
};

// Joins the lines of a sentence the catalog wrapped by hand with a space.
// Every other break stays: blank lines, bullets, label lines and list lines.
export const joinWrappedLines = (text) => {
  const rawLines = text.split("\n");
  const lines = rawLines.map((line) => line.trim());
  const listed = listLines(lines);
  const between = (index, lineEnd, nextStart) =>
    index >= 0 &&
    index + 1 < lines.length &&
    !listed[index + 1] &&
    lineEnd.test(lines[index]) &&
    nextStart.test(lines[index + 1]) &&
    !LABEL_LINE.test(lines[index + 1]);
  // The line stops on a lowercase word or a comma and the next carries on in
  // lowercase.
  const wraps = (index) => between(index, /[a-z,]$/, /^[a-z]/);
  // A capital can also carry a sentence on ("the Age of / Exploration"), but
  // only counts when the sentence is wrapped just before or after it too.
  const wrapsAtCapital = (index) =>
    between(index, /[a-z]$/, /^[A-Z]/) &&
    (wraps(index - 1) || wraps(index + 1));
  return rawLines.reduce((joined, line, index) => {
    if (index === 0) return line;
    return wraps(index - 1) || wrapsAtCapital(index - 1)
      ? `${joined.trimEnd()} ${lines[index]}`
      : `${joined}\n${line}`;
  }, "");
};

// Two or more blank lines in a row, which the catalog leaves between some
// paragraphs.
const BLANK_LINES = /\n(?:[^\S\n]*\n){2,}/g;

// Letters and digits only, so "Thesis Credit: Doctoral" and
// "Thesis credit: doctoral." compare equal.
const comparable = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Whether the line says nothing: a placeholder, or the class title again.
const isEmptyLine = (line, title) =>
  PLACEHOLDER_LINE.test(line) ||
  (comparable(line) !== "" && comparable(line) === comparable(title));

const withoutEmptyFirstLine = (text, title) => {
  const lineEnd = text.indexOf("\n");
  const firstLine = lineEnd === -1 ? text : text.slice(0, lineEnd);
  if (!isEmptyLine(firstLine.trim(), title)) return text;
  return lineEnd === -1 ? "" : text.slice(lineEnd).trim();
};

// The catalog description to show: no leading placeholder or repeat of the
// class title, one blank line between paragraphs, and hand-wrapped sentences
// on one line.
export const catalogDescription = (onestopDesc, title = "") => {
  const text = (onestopDesc ?? "").trim().replace(LEADING_PLACEHOLDER, "");
  return joinWrappedLines(
    withoutEmptyFirstLine(text, title ?? "").replace(BLANK_LINES, "\n\n")
  );
};
