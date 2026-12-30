import assert from "node:assert/strict";
import { test } from "node:test";

/** Loads the catch-all route the way Next does on its first request. */
const loadHandler = async () =>
  (await import("../pages/api/[[...path]].js")).default;

const respond = async () => {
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
  (await loadHandler())({ query: { path: ["nope"] } }, res);
  return response;
};

test("an unknown API path gets a JSON 404 like an unknown class", async () => {
  const response = await respond();
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { success: false, error: "Not found" });
});

test("the JSON 404 is not cached", async () => {
  const response = await respond();
  assert.equal(response.headers["cache-control"], undefined);
});
