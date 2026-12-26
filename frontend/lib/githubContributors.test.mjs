import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fetchGithubContributors } from "./githubContributors.mjs";

const realFetch = globalThis.fetch;
const COLLABORATORS_URL =
  "https://api.github.com/repos/samyok/gophergrades/collaborators";
const GOLDY_URL = "https://api.github.com/users/goldy";
const goldy = {
  login: "goldy",
  name: "Goldy Gopher",
  avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
  html_url: "https://github.com/goldy",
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

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("collaborators and the Devin AI integration come back with the fields the footer reads", async () => {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, ...init });
    return url === COLLABORATORS_URL
      ? Response.json([{ login: "goldy", url: GOLDY_URL }])
      : Response.json({ ...goldy, id: 1, bio: "Ski-U-Mah" });
  };

  assert.deepEqual(await fetchGithubContributors("secret"), [
    goldy,
    devinAiIntegration,
  ]);
  assert.deepEqual(
    requests.map((request) => request.url),
    [COLLABORATORS_URL, GOLDY_URL]
  );
  requests.forEach((request) =>
    assert.equal(request.headers.Authorization, "token secret")
  );
});

test("an error answer for the collaborator list rejects", async () => {
  respondWith({
    [COLLABORATORS_URL]: () =>
      Response.json({ message: "Bad credentials" }, { status: 401 }),
  });

  await assert.rejects(fetchGithubContributors("invalid"), /answered 401/);
});

test("an error answer for one collaborator rejects", async () => {
  respondWith({
    [COLLABORATORS_URL]: () =>
      Response.json([{ login: "goldy", url: GOLDY_URL }]),
    [GOLDY_URL]: () =>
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
