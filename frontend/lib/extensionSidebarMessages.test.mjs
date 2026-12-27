import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

// Runs the Schedule Builder content script on a stub page signed in as
// fakeid01, delivers one message to it, and returns what it posts back and
// the URLs it opens in a new tab.
const deliver = (message) => {
  const listeners = {};
  const elements = {
    "[href='/logout.php']": { innerText: "Sign out (fakeid01)" },
    "#app-container": {},
  };
  const replies = [];
  const opened = [];
  const window = {
    addEventListener: (type, listener) => {
      listeners[type] = listener;
    },
    open: (url, target) => opened.push({ url, target }),
  };
  vm.runInNewContext(sidebarScript, {
    window,
    console: { log: () => {} },
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: {
          // the graphs are not under test here
          get: async () => ({ settings: { "sb:displayGraphsInline": false } }),
        },
        onChanged: { addListener: () => {} },
      },
    },
    document: {
      querySelector: (selector) => elements[selector],
      querySelectorAll: () => [],
    },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });

  const source = {
    postMessage: ({ email }, targetOrigin) =>
      replies.push({ email, targetOrigin }),
  };
  listeners.message({ ...message, source });
  return { replies, opened };
};

const repliesTo = (message) => deliver(message).replies;
const tabsOpenedBy = (message) => deliver(message).opened;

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

test("opens the class page a card on the site asks for", () => {
  assert.deepEqual(
    tabsOpenedBy({
      origin: "https://umn.lol",
      data: { url: "https://umn.lol/class/CSCI1133?ref=ext" },
    }),
    [{ url: "https://umn.lol/class/CSCI1133?ref=ext", target: "_blank" }]
  );
});

test("does not open a URL posted by another origin", () => {
  assert.deepEqual(
    tabsOpenedBy({
      origin: "https://evil.example",
      data: { url: "https://umn.lol/class/CSCI1133?ref=ext" },
    }),
    []
  );
});

test("does not open a URL that points away from the site", () => {
  [
    "https://evil.example/phish",
    "https://umn.lol.evil.example/phish",
    "https://umn.lol@evil.example/phish",
    "//evil.example/phish",
    { href: "https://umn.lol/" },
  ].forEach((url) => {
    assert.deepEqual(
      tabsOpenedBy({ origin: "https://umn.lol", data: { url } }),
      []
    );
  });
});
