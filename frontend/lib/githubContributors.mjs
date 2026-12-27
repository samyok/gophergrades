const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";
const COMMIT_COUNTS_URL =
  "https://api.github.com/repos/samyok/gophergrades/contributors?per_page=100";
// Devin's commits carry it as a co-author, which the commit counts above
// leave out, so they are counted by searching commit messages for its login.
const DEVIN_COMMITS_URL = `https://api.github.com/search/commits?per_page=1&q=${encodeURIComponent(
  'repo:samyok/gophergrades "devin-ai-integration[bot]"'
)}`;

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
 * The repo's collaborators and the Devin AI integration with the fields the
 * footer reads, most commits first; those with equal commits keep GitHub's
 * collaborator order. Rejects when GitHub answers any request with an error
 * (bad token, rate limit, outage) or cannot be reached.
 */
export const fetchGithubContributors = async (token) => {
  const [contribs, commitCounts, devinCommits] = await Promise.all([
    githubJson(COLLABORATORS_URL, token),
    githubJson(COMMIT_COUNTS_URL, token),
    githubJson(DEVIN_COMMITS_URL, token),
  ]);
  const commitsByLogin = new Map(
    commitCounts.map(({ login, contributions }) => [login, contributions])
  );
  commitsByLogin.set(DEVIN_AI_INTEGRATION.login, devinCommits.total_count);
  const commits = ({ login }) => commitsByLogin.get(login) ?? 0;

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
  return [...collaborators, DEVIN_AI_INTEGRATION].sort(
    (a, b) => commits(b) - commits(a)
  );
};
