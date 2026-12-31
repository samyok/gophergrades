import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getContributors } from "./contributors.mjs";

const realFetch = globalThis.fetch;
const goldy = { login: "goldy", name: "Goldy Gopher" };

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("the built file's contributors are returned", async () => {
  let requested;
  globalThis.fetch = async (url) => {
    requested = url;
    return Response.json([goldy]);
  };

  assert.deepEqual(await getContributors(), [goldy]);
  assert.equal(requested, "/contributors.json");
});

test("a missing file gives an empty list", async () => {
  globalThis.fetch = async () =>
    new Response("<!DOCTYPE html>", { status: 404 });

  assert.deepEqual(await getContributors(), []);
});

test("a successful answer that is not JSON gives an empty list", async () => {
  globalThis.fetch = async () => new Response("<!DOCTYPE html>");

  assert.deepEqual(await getContributors(), []);
});

test("an unreachable site gives an empty list", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  assert.deepEqual(await getContributors(), []);
});
