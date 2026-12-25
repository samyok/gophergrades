// Discord rejects an embed whose title or description is longer than this.
const TITLE_LIMIT = 256;
const DESCRIPTION_LIMIT = 4096;

// What pages loaded before they stopped inventing a reporter send for nobody.
const NO_REPORTER = "unknown";

const truncate = (text, limit) =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text;

/**
 * Turns the body of a broken-link report into the title and description of
 * its Discord embed, or null when the body is not a report (no url string).
 * A URL too long for the title is repeated in the description, which holds
 * far more of it.
 */
export const reportEmbed = (body) => {
  if (typeof body?.url !== "string" || !body.url) return null;

  const { url, email, source } = body;
  const title = `Missing URL: https://umn.lol${url}`;
  const reporter = `Reported by ${
    email && email !== NO_REPORTER ? `${email}@umn.edu` : "unknown"
  } on the ${source ?? "??"}`;

  return {
    title: truncate(title, TITLE_LIMIT),
    description: truncate(
      title.length > TITLE_LIMIT
        ? `${reporter}\nhttps://umn.lol${url}`
        : reporter,
      DESCRIPTION_LIMIT
    ),
  };
};
