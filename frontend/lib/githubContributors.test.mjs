import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fetchGithubContributors } from "./githubContributors.mjs";

const realFetch = globalThis.fetch;
const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";
const COMMIT_COUNTS_URL =
  "https://api.github.com/repos/samyok/gophergrades/contributors?per_page=100";
const DEVIN_COMMITS_URL =
  "https://api.github.com/search/commits?per_page=1&q=repo%3Asamyok%2Fgophergrades%20%22devin-ai-integration%5Bbot%5D%22";
const GOLDY_URL = "https://api.github.com/users/goldy";
const SKI_URL = "https://api.github.com/users/ski";
const UMAH_URL = "https://api.github.com/users/umah";
const goldy = {
  login: "goldy",
  name: "Goldy Gopher",
  avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
  html_url: "https://github.com/goldy",
};
const ski = {
  login: "ski",
  name: null,
  avatar_url: "https://avatars.githubusercontent.com/u/2?v=4",
  html_url: "https://github.com/ski",
};
const umah = {
  login: "umah",
  name: "U Mah",
  avatar_url: "https://avatars.githubusercontent.com/u/3?v=4",
  html_url: "https://github.com/umah",
};
const devinAiIntegration = {
  login: "devin-ai-integration[bot]",
  name: "Devin AI",
  avatar_url: "https://avatars.githubusercontent.com/in/811515?v=4",
  html_url: "https://github.com/apps/devin-ai-integration",
};

const respondWith = (responses) => {
  globalThis.fetch = async (url) => responses[url]();
};
const noCommits = {
  [COMMIT_COUNTS_URL]: () => Response.json([]),
  [DEVIN_COMMITS_URL]: () => Response.json({ total_count: 0 }),
};

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("collaborators and the Devin AI integration come back with the fields the footer reads", async () => {
  const requests = [];
  const responses = {
    ...noCommits,
    [COLLABORATORS_URL]: () =>
      Response.json([{ login: "goldy", url: GOLDY_URL }]),
    [GOLDY_URL]: () => Response.json({ ...goldy, id: 1, bio: "Ski-U-Mah" }),
  };
  globalThis.fetch = async (url, init) => {
    requests.push({ url, ...init });
    return responses[url]();
  };

  assert.deepEqual(await fetchGithubContributors("secret"), [
    goldy,
    devinAiIntegration,
  ]);
  assert.deepEqual(
    requests.map((request) => request.url),
    [COLLABORATORS_URL, COMMIT_COUNTS_URL, DEVIN_COMMITS_URL, GOLDY_URL]
  );
  requests.forEach((request) =>
    assert.equal(request.headers.Authorization, "token secret")
  );
});

test("the most commits come first, the Devin AI integration by its co-authored commits", async () => {
  respondWith({
    [COLLABORATORS_URL]: () =>
      Response.json([
        { login: "ski", url: SKI_URL },
        { login: "goldy", url: GOLDY_URL },
        { login: "umah", url: UMAH_URL },
      ]),
    // someone who committed without being a collaborator is not listed
    [COMMIT_COUNTS_URL]: () =>
      Response.json([
        { login: "goldy", contributions: 373 },
        { login: "visitor", contributions: 200 },
        { login: "umah", contributions: 25 },
      ]),
    [DEVIN_COMMITS_URL]: () => Response.json({ total_count: 156 }),
    [SKI_URL]: () => Response.json(ski),
    [GOLDY_URL]: () => Response.json(goldy),
    [UMAH_URL]: () => Response.json(umah),
  });

  assert.deepEqual(await fetchGithubContributors("secret"), [
    goldy,
    devinAiIntegration,
    umah,
    ski,
  ]);
});

test("collaborators with equal commits keep GitHub's order", async () => {
  respondWith({
    ...noCommits,
    [COLLABORATORS_URL]: () =>
      Response.json([
        { login: "umah", url: UMAH_URL },
        { login: "ski", url: SKI_URL },
      ]),
    [SKI_URL]: () => Response.json(ski),
    [UMAH_URL]: () => Response.json(umah),
  });

  assert.deepEqual(await fetchGithubContributors("secret"), [
    umah,
    ski,
    devinAiIntegration,
  ]);
});

test("an error answer for the collaborator list rejects", async () => {
  respondWith({
    ...noCommits,
    [COLLABORATORS_URL]: () =>
      Response.json({ message: "Bad credentials" }, { status: 401 }),
  });

  await assert.rejects(fetchGithubContributors("invalid"), /answered 401/);
});

test("an error answer for one collaborator rejects", async () => {
  respondWith({
    ...noCommits,
    [COLLABORATORS_URL]: () =>
      Response.json([{ login: "goldy", url: GOLDY_URL }]),
    [GOLDY_URL]: () =>
      Response.json({ message: "API rate limit exceeded" }, { status: 403 }),
  });

  await assert.rejects(fetchGithubContributors("secret"), /answered 403/);
});

test("an error answer for the Devin AI integration's commits rejects", async () => {
  respondWith({
    ...noCommits,
    [COLLABORATORS_URL]: () => Response.json([]),
    [DEVIN_COMMITS_URL]: () =>
      Response.json({ message: "API rate limit exceeded" }, { status: 403 }),
  });

  await assert.rejects(fetchGithubContributors("secret"), /answered 403/);
});

test("an unreachable GitHub rejects", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };

  await assert.rejects(fetchGithubContributors("secret"), /fetch failed/);
});
