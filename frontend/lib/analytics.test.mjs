import assert from "node:assert/strict";
import test from "node:test";
import { gtagInitScript, gtagScriptUrl, trackSearch } from "./analytics.mjs";

test("a search is sent as Google Analytics' search event", () => {
  const calls = [];
  trackSearch("csci 1133", { gtag: (...args) => calls.push(args) });
  assert.deepEqual(calls, [["event", "search", { search_term: "csci 1133" }]]);
});

test("a search is not sent when the tag is not on the page", () => {
  assert.doesNotThrow(() => trackSearch("csci 1133", {}));
});

test("the tag is loaded and configured for the measurement ID", () => {
  assert.equal(
    gtagScriptUrl("G-ABC123"),
    "https://www.googletagmanager.com/gtag/js?id=G-ABC123"
  );
  assert.match(gtagInitScript("G-ABC123"), /gtag\("config", "G-ABC123"\);$/);
});
