import assert from "node:assert/strict";
import { test } from "node:test";
import { withJsonErrors } from "./apiErrors.mjs";

const respond = async (handler) => {
  const response = { statusCode: 200, body: undefined };
  const res = {
    status(code) {
      response.statusCode = code;
      return res;
    },
    json(body) {
      response.body = body;
    },
  };
  await withJsonErrors(handler)({ query: {} }, res);
  return response;
};

test("a route that fails answers 500 with a JSON error", async (t) => {
  t.mock.method(console, "error", () => {});
  const response = await respond(async () => {
    throw new Error("SQLITE_CANTOPEN: unable to open database file");
  });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.body, {
    success: false,
    error: "Internal server error",
  });
});

test("a route that answers is left alone", async () => {
  const response = await respond(async (req, res) => {
    res.status(404).json({ success: false, error: "Class not found" });
  });
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { success: false, error: "Class not found" });
});
