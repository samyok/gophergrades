const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";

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
 * The repo's collaborators with the fields the footer reads. Rejects when
 * GitHub answers any request with an error (bad token, rate limit, outage)
 * or cannot be reached.
 */
export const fetchGithubContributors = async (token) => {
  const contribs = await githubJson(COLLABORATORS_URL, token);
  // the collaborator list has no names, so each user is fetched for theirs
  return Promise.all(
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
};
