const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";
const GRAPHQL_URL = "https://api.github.com/graphql";
// Every author of each commit on the default branch, co-authors included.
const COMMIT_AUTHORS_QUERY = `
  query ($cursor: String) {
    repository(owner: "samyok", name: "gophergrades") {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, after: $cursor) {
              pageInfo { hasNextPage endCursor }
              nodes { authors(first: 100) { nodes { user { login } } } }
            }
          }
        }
      }
    }
  }
`;

// GitHub Apps are never collaborators, so the footer lists this one by hand.
const DEVIN_AI_INTEGRATION = {
  login: "devin-ai-integration[bot]",
  name: "Devin AI",
  avatar_url: "https://avatars.githubusercontent.com/in/811515?v=4",
  html_url: "https://github.com/apps/devin-ai-integration",
};

// A request GitHub never answers must not hold up the build that waits on it.
const REQUEST_TIMEOUT_MS = 10_000;

const githubJson = async (url, token, init) => {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      Authorization: `token ${token}`,
    },
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${url}`);
  return res.json();
};

const fetchCommitAuthorsPage = async (token, cursor) => {
  const { data, errors } = await githubJson(GRAPHQL_URL, token, {
    method: "POST",
    body: JSON.stringify({
      query: COMMIT_AUTHORS_QUERY,
      variables: { cursor },
    }),
  });
  if (errors) {
    throw new Error(`GitHub answered ${errors[0].message} for ${GRAPHQL_URL}`);
  }
  return data.repository.defaultBranchRef.target.history;
};

/**
 * How many commits on the default branch each login authored or co-authored.
 * Authors GitHub cannot match to an account are not counted.
 */
const fetchCommitsByLogin = async (token) => {
  const commitsByLogin = new Map();
  let cursor = null;
  do {
    // each page needs the cursor the one before it returned
    // eslint-disable-next-line no-await-in-loop
    const { nodes, pageInfo } = await fetchCommitAuthorsPage(token, cursor);
    nodes
      .flatMap((commit) => commit.authors.nodes)
      .filter((author) => author.user)
      .forEach(({ user: { login } }) =>
        commitsByLogin.set(login, (commitsByLogin.get(login) ?? 0) + 1)
      );
    cursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  } while (cursor);
  return commitsByLogin;
};

/**
 * The repo's collaborators and the Devin AI integration with the fields the
 * footer reads, most commits first; those with equal commits keep GitHub's
 * collaborator order. Rejects when GitHub answers any request with an error
 * (bad token, rate limit, outage) or cannot be reached.
 */
export const fetchGithubContributors = async (token) => {
  const [contribs, commitsByLogin] = await Promise.all([
    githubJson(COLLABORATORS_URL, token),
    fetchCommitsByLogin(token),
  ]);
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
