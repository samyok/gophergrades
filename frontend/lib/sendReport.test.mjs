import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { sendReport } from "./sendReport.mjs";

const realFetch = globalThis.fetch;
const report = { url: "/nope", email: "goldy", source: "website" };

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("an accepted report is sent as JSON and resolves to true", async () => {
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url, ...init };
    return new Response(JSON.stringify({ message: "Success" }));
  };

  assert.equal(await sendReport(report), true);
  assert.equal(request.url, "/api/report");
  assert.equal(request.method, "POST");
  assert.deepEqual(JSON.parse(request.body), report);
});

test("a report the server rejects resolves to false", async () => {
  globalThis.fetch = async () => new Response(null, { status: 500 });

  assert.equal(await sendReport(report), false);
});

test("a report that never reaches the server resolves to false", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  assert.equal(await sendReport(report), false);
});
