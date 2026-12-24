import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const backgroundScript = readFileSync(
  new URL("../../chrome-extension/background.js", import.meta.url),
  "utf8"
);

const defaults = {
  "sb:displayGraphsInline": true,
  "sb:showMapOfClasses": true,
  "myu:addToCalendarButton": true,
};

// Runs the extension's service worker against a stubbed chrome API, fires
// onInstalled, and returns the settings left in storage.
const settingsAfterInstalled = async (stored) => {
  const storage = { ...stored };
  let onInstalled;
  const addListener = () => {};
  const chrome = {
    omnibox: { onInputEntered: { addListener } },
    action: { onClicked: { addListener } },
    runtime: {
      onMessage: { addListener },
      onInstalled: {
        addListener: (listener) => {
          onInstalled = listener;
        },
      },
    },
    storage: {
      sync: {
        get: async (key) => (key in storage ? { [key]: storage[key] } : {}),
        set: async (items) => {
          Object.assign(storage, items);
        },
      },
    },
  };
  vm.runInNewContext(backgroundScript, { chrome });
  await onInstalled();
  return { ...storage.settings };
};

test("a fresh install stores the default settings", async () => {
  assert.deepEqual(await settingsAfterInstalled({}), defaults);
});

test("an update keeps settings that were switched off", async () => {
  const settings = { ...defaults, "sb:displayGraphsInline": false };
  assert.deepEqual(await settingsAfterInstalled({ settings }), settings);
});

test("an update fills in settings added since the last version", async () => {
  const settings = { "sb:displayGraphsInline": false };
  assert.deepEqual(await settingsAfterInstalled({ settings }), {
    ...defaults,
    "sb:displayGraphsInline": false,
  });
});
