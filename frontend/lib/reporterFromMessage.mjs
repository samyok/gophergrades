// The pages the extension embeds the site in (see its manifest).
const SCHEDULE_BUILDER = /^https:\/\/([\w-]+\.)*schedulebuilder\.umn\.edu$/;

/**
 * The internet ID a window message names as the reporter of a broken link,
 * or null when the message is not the extension's answer: it must come from
 * the Schedule Builder page embedding the site and carry an ID.
 */
export const reporterFromMessage = (event, embedder) => {
  const email = event.data?.email;
  return event.source === embedder &&
    SCHEDULE_BUILDER.test(event.origin) &&
    typeof email === "string" &&
    email
    ? email
    : null;
};
