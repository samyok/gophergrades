import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fetchGithubContributors } from "../lib/githubContributors.mjs";

// Runs before `next build`: asks GitHub for the footer's contributors once
// per deployment and writes them where the site serves them as a static file,
// so no request has to.
const OUTPUT = new URL("../public/contributors.json", import.meta.url);
const ENV_FILE = new URL("../.env", import.meta.url);
const ATTEMPTS = 3;

// Next.js reads .env for the site; this runs before it, so reads it too.
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

/**
 * The contributors, or an empty list (the footer then shows only its lead
 * cards) when there is no token or GitHub fails every attempt: a GitHub
 * outage should not block a deployment.
 */
const contributorsOrNone = async (token) => {
  if (!token) {
    // eslint-disable-next-line no-console
    console.warn("GITHUB_TOKEN is not set: the footer lists no contributors");
    return [];
  }
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      // a retry only follows a failed attempt
      // eslint-disable-next-line no-await-in-loop
      return await fetchGithubContributors(token);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn(`Contributors attempt ${attempt} of ${ATTEMPTS}:`, error);
    }
  }
  return [];
};

const contributors = await contributorsOrNone(process.env.GITHUB_TOKEN);
await writeFile(OUTPUT, JSON.stringify(contributors));
// eslint-disable-next-line no-console
console.log(`Wrote ${contributors.length} contributors to ${OUTPUT.pathname}`);
