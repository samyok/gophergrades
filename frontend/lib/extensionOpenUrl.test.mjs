import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const sidebarScript = readFileSync(
  new URL("../../chrome-extension/sidebar/sidebar.js", import.meta.url),
  "utf8"
);

// Runs the Schedule Builder content script on a stub page, delivers one
// message to it, and returns the URLs it opens in a new tab.
const tabsOpenedBy = (message) => {
  const listeners = {};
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
    chrome: { runtime: { getURL: (path) => path } },
    document: { querySelector: () => ({}) },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });

  listeners.message(message);
  return opened;
};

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
