import assert from "node:assert/strict";
import { test } from "node:test";
import { DATA_CACHE_CONTROL } from "./cacheControl.mjs";
import { createSearchHandler } from "./searchHandler.mjs";

const RESULTS = { departments: [], classes: [{ id: 1 }], professors: [] };

const respond = async (query, getSearch = async () => RESULTS) => {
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
  await createSearchHandler(getSearch)({ query }, res);
  return response;
};

test("search results are cached like the other data routes", async () => {
  const response = await respond({ q: "csci" });
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["cache-control"], DATA_CACHE_CONTROL);
  assert.deepEqual(response.body, { success: true, data: RESULTS });
});

test("the search runs on the query exactly as it was typed", async () => {
  const searched = [];
  const getSearch = async (q) => {
    searched.push(q);
    return RESULTS;
  };
  await respond({ q: "CSCI 2041" }, getSearch);
  await respond({ q: ["csci", "math"] }, getSearch);
  assert.deepEqual(searched, ["CSCI 2041", "csci"]);
});

["\u0301", "=", "\\", "`", "[]", " ] "].forEach((blank) => {
  test(`an empty result for a blank search (${JSON.stringify(
    blank
  )}) is cached without a search`, async () => {
    const response = await respond({ q: blank }, async () => {
      throw new Error("searched the database");
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], DATA_CACHE_CONTROL);
    assert.deepEqual(response.body, {
      success: true,
      data: { departments: [], classes: [], professors: [] },
    });
  });
});

[{}, { q: "" }].forEach((query) => {
  test(`a missing query (${JSON.stringify(query)}) is not cached`, async () => {
    const response = await respond(query);
    assert.equal(response.statusCode, 400);
    assert.equal(response.headers["cache-control"], undefined);
  });
});

test("a failed search sets no cache header", async () => {
  const headers = {};
  const res = {
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
  };
  const failing = createSearchHandler(async () => {
    throw new Error("database unavailable");
  });
  await assert.rejects(failing({ query: { q: "csci" } }, res), {
    message: "database unavailable",
  });
  assert.deepEqual(headers, {});
});
