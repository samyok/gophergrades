import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const backgroundScript = readExtensionScript("background.js");

// Runs the extension's service worker against a stubbed chrome API and returns
// its runtime.onMessage listener with a record of what it did.
const loadBackground = () => {
  const calls = { stored: [], tabs: [] };
  let onMessage;
  const addListener = () => {};
  const chrome = {
    omnibox: { onInputEntered: { addListener } },
    runtime: {
      onMessage: {
        addListener: (listener) => {
          onMessage = listener;
        },
      },
      onInstalled: { addListener },
      getURL: (path) => `chrome-extension://id/${path}`,
    },
    storage: {
      local: {
        set: async (items) => {
          calls.stored.push({ ...items });
        },
      },
    },
    tabs: {
      create: async (tab) => {
        calls.tabs.push({ ...tab });
      },
    },
  };
  vm.runInNewContext(backgroundScript, { chrome });
  return { onMessage, calls };
};

const settle = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

test("openCalendarTab stores the calendar and opens the import page", async () => {
  const { onMessage, calls } = loadBackground();
  onMessage({ type: "openCalendarTab", data: "BEGIN:VCALENDAR" });
  await settle();
  assert.deepEqual(calls.stored, [{ cal: "BEGIN:VCALENDAR" }]);
  assert.deepEqual(calls.tabs, [
    { url: "chrome-extension://id/frontend/gcal/add.html" },
  ]);
});

[
  ["an unknown type", { type: "somethingElse" }],
  ["no type", {}],
  ["an inherited property name as its type", { type: "toString" }],
  ["no body", undefined],
].forEach(([name, message]) => {
  test(`a message with ${name} is ignored`, async () => {
    const { onMessage, calls } = loadBackground();
    assert.doesNotThrow(() => onMessage(message));
    await settle();
    assert.deepEqual(calls, { stored: [], tabs: [] });
  });
});
