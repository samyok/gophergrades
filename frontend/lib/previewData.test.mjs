import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchPreviewData, previewDataUrl } from "./previewData.mjs";

const respondWith = (body, status) => async () =>
  new Response(JSON.stringify(body), { status });

test("returns the record of a successful lookup", async () => {
  const data = { class_desc: "Intro to Programming" };
  const fetcher = respondWith({ success: true, data }, 200);

  assert.deepEqual(
    await fetchPreviewData("/api/class/CSCI1133", fetcher),
    data
  );
});

test("returns null for an unknown id", async () => {
  const fetcher = respondWith(
    { success: false, error: "Class not found" },
    404
  );

  assert.equal(await fetchPreviewData("/api/class/NOPE1", fetcher), null);
});

test("throws when the API fails, rather than reporting a missing record", async () => {
  const fetcher = async () =>
    new Response("<html>error</html>", { status: 500 });

  await assert.rejects(
    fetchPreviewData("/api/class/CSCI1133", fetcher),
    /failed with 500/
  );
});

test("builds the API URL for an id on the request's origin", () => {
  assert.equal(
    previewDataUrl("class", "CSCI1133", "https://umn.lol/api/image/class/x")
      .href,
    "https://umn.lol/api/class/CSCI1133"
  );
});

test("keeps an id with path or query characters in one path segment", () => {
  const url = previewDataUrl(
    "class",
    "../image/class/csci 1133?x",
    "https://umn.lol/"
  );
  assert.equal(url.origin, "https://umn.lol");
  assert.equal(url.pathname, "/api/class/..%2Fimage%2Fclass%2Fcsci%201133%3Fx");
  assert.equal(url.search, "");
});
