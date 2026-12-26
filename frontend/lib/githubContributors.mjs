const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";

// GitHub Apps are never collaborators, so the footer lists this one by hand.
const DEVIN_AI_INTEGRATION = {
  login: "devin-ai-integration[bot]",
  name: "Devin AI",
  avatar_url: "https://avatars.githubusercontent.com/in/811515?v=4",
  html_url: "https://github.com/apps/devin-ai-integration",
};

const githubJson = async (url, token) => {
  const res = await fetch(url, {
    headers: {
      Authorization: `token ${token}`,
    },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${url}`);
  return res.json();
};

/**
 * The repo's collaborators, then the Devin AI integration, with the fields
 * the footer reads. Rejects when
 * GitHub answers any request with an error (bad token, rate limit, outage)
 * or cannot be reached.
 */
export const fetchGithubContributors = async (token) => {
  const contribs = await githubJson(COLLABORATORS_URL, token);
  // the collaborator list has no names, so each user is fetched for theirs
  const collaborators = await Promise.all(
    contribs.map(async (contrib) => {
      const user = await githubJson(contrib.url, token);
      return {
        login: user.login,
        name: user.name,
        avatar_url: user.avatar_url,
        html_url: user.html_url,
      };
    })
  );
  return [...collaborators, DEVIN_AI_INTEGRATION];
};
