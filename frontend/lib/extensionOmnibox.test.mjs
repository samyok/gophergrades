import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const backgroundScript = readExtensionScript("background.js");
const searchUrl = "https://umn.lol/?ref=omni&q=csci%202041";

// Runs the extension's service worker against a stubbed chrome API, enters a
// "gg" omnibox search the given way, and returns the tab calls it made.
const tabCallsAfterSearch = (disposition) => {
  const calls = [];
  let onInputEntered;
  const addListener = () => {};
  const chrome = {
    omnibox: {
      onInputEntered: {
        addListener: (listener) => {
          onInputEntered = listener;
        },
      },
    },
    runtime: {
      onMessage: { addListener },
      onInstalled: { addListener },
    },
    tabs: {
      update: (properties) => calls.push({ update: { ...properties } }),
      create: (properties) => calls.push({ create: { ...properties } }),
    },
  };
  vm.runInNewContext(backgroundScript, { chrome });
  onInputEntered("csci 2041", disposition);
  return calls;
};

test("Enter searches in the current tab", () => {
  assert.deepEqual(tabCallsAfterSearch("currentTab"), [
    { update: { url: searchUrl } },
  ]);
});

test("Alt+Enter searches in a new tab", () => {
  assert.deepEqual(tabCallsAfterSearch("newForegroundTab"), [
    { create: { url: searchUrl } },
  ]);
});

test("a background-tab search leaves the current tab in front", () => {
  assert.deepEqual(tabCallsAfterSearch("newBackgroundTab"), [
    { create: { url: searchUrl, active: false } },
  ]);
});
