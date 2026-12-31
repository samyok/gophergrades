import { BROWSER_MAX_AGE } from "../../lib/cacheControl.mjs";
import { fetchGithubContributors } from "../../lib/githubContributors.mjs";

export default async function handler(req, res) {
  if (!process.env.GITHUB_TOKEN) {
    res.status(401).json({
      // 401 - user does not have valid credentials
      success: false,
      data: [],
    });
    return;
  }
  let contribsWithNames;
  try {
    contribsWithNames = await fetchGithubContributors(process.env.GITHUB_TOKEN);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(error);
    res.status(502).json({
      // 502 - GitHub did not give us the contributors
      success: false,
      data: [],
    });
    return;
  }

  // cache this request for a month at the CDN
  res.setHeader(
    "Cache-Control",
    `public, max-age=${BROWSER_MAX_AGE}, s-maxage=${
      60 * 60 * 24 * 30
    }, stale-while-revalidate=${
      60 * 60 * 24 * 30 // if loaded within a month, use the stale cache, but re-render in the background
    }`
  );

  res.status(200).json({
    success: true,
    data: contribsWithNames,
  });
}
