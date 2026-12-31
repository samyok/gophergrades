import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { OffScreenObserver, readExtensionScript } from "./extensionScript.mjs";

const sidebarScript = readExtensionScript("sidebar/sidebar.js");

// Runs the Schedule Builder content script on a stub page signed in as
// fakeid01, delivers one message to it, and returns what it posts back and
// the URLs it opens in a new tab. The page holds two grade frames, 110px tall:
// the first shows the page the message comes from, unless `source` names
// another window, or null: the window of a frame removed since it posted.
const deliver = ({ source: sender, ...message }) => {
  const listeners = {};
  const elements = {
    "[href='/logout.php']": { innerText: "Sign out (fakeid01)" },
    "#app-container": {},
  };
  const replies = [];
  const opened = [];
  const source = {
    postMessage: ({ email }, targetOrigin) =>
      replies.push({ email, targetOrigin }),
  };
  const frames = [source, {}].map((contentWindow) => ({
    contentWindow,
    style: { height: "110px" },
    classList: { add: () => {} },
    getRootNode: () => ({ host: { closest: () => null } }),
  }));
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
      runtime: { getURL: (path) => `chrome-extension://gophergrades/${path}` },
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
      querySelectorAll: (selector) =>
        selector === ".gopher-grades-container"
          ? frames.map((frame) => ({
              shadowRoot: { querySelector: () => frame },
            }))
          : [],
    },
    IntersectionObserver: OffScreenObserver,
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
  });

  listeners.message({
    ...message,
    source: sender === undefined ? source : sender,
  });
  return {
    replies,
    opened,
    frameHeights: frames.map((frame) => frame.style.height),
  };
};

const repliesTo = (message) => deliver(message).replies;
const tabsOpenedBy = (message) => deliver(message).opened;
const frameHeightsAfter = (message) => deliver(message).frameHeights;

test("answers the site's request for the internet ID once, to the site only", () => {
  assert.deepEqual(
    repliesTo({ origin: "https://umn.lol", data: { requestEmail: true } }),
    [{ email: "fakeid01", targetOrigin: "https://umn.lol" }]
  );
});

test("answers the same request from the extension's notice for a section with no instructor", () => {
  assert.deepEqual(
    repliesTo({
      origin: "chrome-extension://gophergrades",
      data: { requestEmail: true },
    }),
    [{ email: "fakeid01", targetOrigin: "chrome-extension://gophergrades" }]
  );
});

test("ignores a request from a frame removed before its message arrives", () => {
  assert.deepEqual(
    repliesTo({
      origin: "https://umn.lol",
      data: { requestEmail: true },
      source: null,
    }),
    []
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

test("makes a frame as tall as the page in it reports, and no other frame", () => {
  assert.deepEqual(
    frameHeightsAfter({ origin: "https://umn.lol", data: { height: 161 } }),
    ["161px", "110px"]
  );
});

test("does not resize a frame for another origin", () => {
  assert.deepEqual(
    frameHeightsAfter({
      origin: "https://evil.example",
      data: { height: 5000 },
    }),
    ["110px", "110px"]
  );
});

test("does not resize a frame to something that is not a height", () => {
  ["161", 0, -20, NaN, Infinity, null, { valueOf: () => 161 }].forEach(
    (height) => {
      assert.deepEqual(
        frameHeightsAfter({ origin: "https://umn.lol", data: { height } }),
        ["110px", "110px"]
      );
    }
  );
});

test("does not resize a frame for a umn.lol window that is not a grade frame", () => {
  assert.deepEqual(
    frameHeightsAfter({
      origin: "https://umn.lol",
      data: { height: 161 },
      source: {},
    }),
    ["110px", "110px"]
  );
});

test("fits a frame to six stacked instructor cards", () => {
  assert.deepEqual(
    frameHeightsAfter({ origin: "https://umn.lol", data: { height: 991 } }),
    ["991px", "110px"]
  );
});

test("does not make a frame taller than 2000px", () => {
  assert.deepEqual(
    frameHeightsAfter({ origin: "https://umn.lol", data: { height: 50000 } }),
    ["2000px", "110px"]
  );
});
