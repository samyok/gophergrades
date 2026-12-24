import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchPreviewData } from "./previewData.mjs";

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

test("returns null when the API fails without a JSON body", async () => {
  const fetcher = async () =>
    new Response("<html>error</html>", { status: 500 });

  assert.equal(await fetchPreviewData("/api/class/CSCI1133", fetcher), null);
});
