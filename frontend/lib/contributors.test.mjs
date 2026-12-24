import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getContributors } from "./contributors.mjs";

const realFetch = globalThis.fetch;
const goldy = { login: "goldy", name: "Goldy Gopher" };

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("the route's contributors are returned", async () => {
  let requested;
  globalThis.fetch = async (url) => {
    requested = url;
    return Response.json({ success: true, data: [goldy] });
  };

  assert.deepEqual(await getContributors(), [goldy]);
  assert.equal(requested, "/api/contributors");
});

test("a failed route gives an empty list", async () => {
  globalThis.fetch = async () =>
    Response.json({ success: false, data: [] }, { status: 502 });

  assert.deepEqual(await getContributors(), []);
});

test("an error page instead of JSON gives an empty list", async () => {
  globalThis.fetch = async () =>
    new Response("Internal Server Error", { status: 500 });

  assert.deepEqual(await getContributors(), []);
});

test("an unreachable route gives an empty list", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  assert.deepEqual(await getContributors(), []);
});
