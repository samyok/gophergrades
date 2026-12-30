import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { apiNotFound } from "./apiNotFound.mjs";

const respond = () => {
  const response = { statusCode: 200, headers: {}, body: undefined };
  const res = {
    status(code) {
      response.statusCode = code;
      return res;
    },
    setHeader(name, value) {
      response.headers[name.toLowerCase()] = value;
    },
    json(body) {
      response.body = body;
    },
  };
  apiNotFound({ query: { path: ["nope"] } }, res);
  return response;
};

test("an unknown API path gets a JSON 404 like an unknown class", () => {
  const response = respond();
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { success: false, error: "Not found" });
});

test("the JSON 404 is not cached", () => {
  assert.equal(respond().headers["cache-control"], undefined);
});

// An optional catch-all has the lowest priority, so it serves /api itself and
// every path below it that no other route file matches.
test("the catch-all route covers /api and everything under it", () => {
  assert.equal(
    existsSync(new URL("../pages/api/[[...path]].js", import.meta.url)),
    true
  );
});
