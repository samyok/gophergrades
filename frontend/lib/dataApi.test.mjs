import assert from "node:assert/strict";
import { test } from "node:test";
import { DATA_CACHE_CONTROL } from "./cacheControl.mjs";
import { dataApiHandler } from "./dataApi.mjs";

const handler = dataApiHandler({
  param: "classCode",
  loadInfo: async (id) => (id === "CSCI1133" ? [{ class_name: id }] : []),
  loadDistributions: async (id) => [{ class_name: id, term: 1229 }],
  notFound: "Class not found",
});

const respond = async (query) => {
  const response = { statusCode: 200, headers: {}, body: undefined };
  const res = {
    setHeader(name, value) {
      response.headers[name] = value;
    },
    status(code) {
      response.statusCode = code;
      return res;
    },
    json(body) {
      response.body = body;
    },
  };
  await handler({ query }, res);
  return response;
};

test("a known id answers its record with distributions, cached", async () => {
  assert.deepEqual(await respond({ classCode: "CSCI1133" }), {
    statusCode: 200,
    headers: { "Cache-Control": DATA_CACHE_CONTROL },
    body: {
      success: true,
      data: {
        class_name: "CSCI1133",
        distributions: [{ class_name: "CSCI1133", term: 1229 }],
      },
    },
  });
});

test("an unknown id answers the route's 404, uncached", async () => {
  assert.deepEqual(await respond({ classCode: "NOPE1" }), {
    statusCode: 404,
    headers: {},
    body: { success: false, error: "Class not found" },
  });
});
