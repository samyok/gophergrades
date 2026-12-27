import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fetchGithubContributors } from "./githubContributors.mjs";

const realFetch = globalThis.fetch;
const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";
const GRAPHQL_URL = "https://api.github.com/graphql";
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
  globalThis.fetch = async (url, init) => responses[url](init);
};

/**
 * Answers the commit authors query. Each page is a list of commits, each
 * commit the logins of its authors (null for one GitHub matches to nobody).
 */
const commitPages =
  (...pages) =>
  ({ body }) => {
    const { cursor } = JSON.parse(body).variables;
    const page = cursor === null ? 0 : Number(cursor);
    return Response.json({
      data: {
        repository: {
          defaultBranchRef: {
            target: {
              history: {
                pageInfo: {
                  hasNextPage: page + 1 < pages.length,
                  endCursor: String(page + 1),
                },
                nodes: pages[page].map((logins) => ({
                  authors: {
                    nodes: logins.map((login) => ({
                      user: login && { login },
                    })),
                  },
                })),
              },
            },
          },
        },
      },
    });
  };
const noCommits = { [GRAPHQL_URL]: commitPages([]) };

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
    return responses[url](init);
  };

  assert.deepEqual(await fetchGithubContributors("secret"), [
    goldy,
    devinAiIntegration,
  ]);
  assert.deepEqual(
    requests.map((request) => request.url).sort(),
    [COLLABORATORS_URL, GRAPHQL_URL, GOLDY_URL].sort()
  );
  requests.forEach((request) =>
    assert.equal(request.headers.Authorization, "token secret")
  );
});

test("the most commits come first, authored and co-authored counted alike on every page", async () => {
  respondWith({
    [COLLABORATORS_URL]: () =>
      Response.json([
        { login: "ski", url: SKI_URL },
        { login: "goldy", url: GOLDY_URL },
        { login: "umah", url: UMAH_URL },
      ]),
    // "visitor" committed without being a collaborator, so is not listed
    [GRAPHQL_URL]: commitPages(
      [
        ["goldy", "devin-ai-integration[bot]"],
        ["goldy", "devin-ai-integration[bot]", "umah"],
        ["visitor", null],
      ],
      [["goldy"], ["visitor"]],
      [
        ["goldy", "ski"],
        ["goldy", "umah"],
        ["goldy", "umah"],
      ]
    ),
    [SKI_URL]: () => Response.json(ski),
    [GOLDY_URL]: () => Response.json(goldy),
    [UMAH_URL]: () => Response.json(umah),
  });

  // goldy 6, umah 3, Devin AI 2, ski 1
  assert.deepEqual(await fetchGithubContributors("secret"), [
    goldy,
    umah,
    devinAiIntegration,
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

test("an error answer for the commit authors rejects", async () => {
  respondWith({
    [COLLABORATORS_URL]: () => Response.json([]),
    [GRAPHQL_URL]: () =>
      Response.json({ message: "API rate limit exceeded" }, { status: 403 }),
  });

  await assert.rejects(fetchGithubContributors("secret"), /answered 403/);
});

test("a commit authors answer that carries errors rejects", async () => {
  respondWith({
    [COLLABORATORS_URL]: () => Response.json([]),
    [GRAPHQL_URL]: () =>
      Response.json({ errors: [{ message: "Something went wrong" }] }),
  });

  await assert.rejects(
    fetchGithubContributors("secret"),
    /Something went wrong/
  );
});

test("an unreachable GitHub rejects", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };

  await assert.rejects(fetchGithubContributors("secret"), /fetch failed/);
});
