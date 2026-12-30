import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "../pages/api/[[...path]].js";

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
  handler({ query: { path: ["nope"] } }, res);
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
