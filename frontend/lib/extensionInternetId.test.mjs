import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const sidebarScript = readFileSync(
  new URL("../../chrome-extension/sidebar/sidebar.js", import.meta.url),
  "utf8"
);

// Runs the Schedule Builder content script on a stub page signed in as
// fakeid01, delivers one message to it, and returns what it posts back.
const repliesTo = (message) => {
  const listeners = {};
  const elements = {
    "[href='/logout.php']": { innerText: "Sign out (fakeid01)" },
    "#app-container": {},
  };
  const window = {
    addEventListener: (type, listener) => {
      listeners[type] = listener;
    },
  };
  vm.runInNewContext(sidebarScript, {
    window,
    console: { log: () => {} },
    chrome: { runtime: { getURL: (path) => path } },
    document: { querySelector: (selector) => elements[selector] },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });

  const replies = [];
  const source = {
    postMessage: ({ email }, targetOrigin) =>
      replies.push({ email, targetOrigin }),
  };
  listeners.message({ ...message, source });
  return replies;
};

test("answers the site's request for the internet ID once, to the site only", () => {
  assert.deepEqual(
    repliesTo({ origin: "https://umn.lol", data: { requestEmail: true } }),
    [{ email: "fakeid01", targetOrigin: "https://umn.lol" }]
  );
});

test("does not answer a request from another origin", () => {
  assert.deepEqual(
    repliesTo({
      origin: "https://other.example",
      data: { requestEmail: true },
    }),
    []
  );
});

test("does not answer other messages from the site", () => {
  assert.deepEqual(
    repliesTo({ origin: "https://umn.lol", data: { height: 120 } }),
    []
  );
});
