import { REPORT_PROBLEMS } from "./reportProblems.mjs";

// Discord rejects an embed whose title or description is longer than this.
const TITLE_LIMIT = 256;
const DESCRIPTION_LIMIT = 4096;

// What pages loaded before they stopped inventing a reporter send for nobody.
const NO_REPORTER = "unknown";

const truncate = (text, limit) =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text;

/**
 * Turns the body of a report into the title and description of its Discord
 * embed, or null when the body is not a report (no url string, or a problem
 * that is not one of `REPORT_PROBLEMS`). A report without a problem is a
 * broken link; one with a problem is about a page that exists. A URL too long
 * for the title is repeated in the description, which holds far more of it.
 */
export const reportEmbed = (body) => {
  if (typeof body?.url !== "string" || !body.url) return null;

  const { url, email, source, problem } = body;
  const isProblem = problem !== undefined;
  if (
    isProblem &&
    (typeof problem !== "string" || !Object.hasOwn(REPORT_PROBLEMS, problem))
  ) {
    return null;
  }

  const title = `${
    isProblem ? "Problem reported" : "Missing URL"
  }: https://umn.lol${url}`;
  const reporter = `Reported by ${
    email && email !== NO_REPORTER ? `${email}@umn.edu` : "unknown"
  } on the ${source ?? "??"}`;
  const lines = [
    ...(isProblem ? [REPORT_PROBLEMS[problem]] : []),
    reporter,
    ...(title.length > TITLE_LIMIT ? [`https://umn.lol${url}`] : []),
  ];

  return {
    title: truncate(title, TITLE_LIMIT),
    description: truncate(lines.join("\n"), DESCRIPTION_LIMIT),
  };
};
