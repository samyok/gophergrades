import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const popupScript = readExtensionScript("frontend/popup/popup.js");

// Runs the popup against a stubbed chrome API whose storage answers a turn
// later, as the browser's does, flips the given checkboxes one right after
// the other, and returns the settings left in storage.
const settingsAfterToggling = async (stored, toggles) => {
  const storage = { settings: stored };
  const inputs = Object.keys(toggles).map((id) => {
    const input = {
      id,
      addEventListener: (type, listener) => {
        input.change = listener;
      },
    };
    return input;
  });
  const element = { style: {} };
  const chrome = {
    storage: {
      sync: {
        get: async (key, callback) => {
          await nextTurn();
          const data = { [key]: storage[key] };
          callback?.(data);
          return data;
        },
        set: async (items) => {
          await nextTurn();
          Object.assign(storage, items);
        },
      },
    },
    runtime: { getManifest: () => ({ version: "0.0.0" }) },
  };
  // an exclusive lock, as the browser's Web Locks API grants: one holder at a
  // time, in the order asked
  let lock = Promise.resolve();
  const navigator = {
    locks: {
      request: (name, callback) => {
        lock = lock.then(callback, callback);
        return lock;
      },
    },
  };
  const document = {
    getElementById: () => element,
    querySelector: () => element,
    querySelectorAll: () => inputs,
  };
  vm.runInNewContext(popupScript, { chrome, document, navigator });
  await nextTurn();
  inputs.forEach((input) =>
    input.change({ target: { id: input.id, checked: toggles[input.id] } })
  );
  for (let turn = 0; turn < 10; turn += 1) await nextTurn();
  return { ...storage.settings };
};

test("two settings switched off in quick succession are both saved", async () => {
  const stored = {
    "sb:displayGraphsInline": true,
    "sb:showMapOfClasses": true,
    "myu:addToCalendarButton": true,
  };
  const toggles = {
    "sb:displayGraphsInline": false,
    "sb:showMapOfClasses": false,
  };
  assert.deepEqual(await settingsAfterToggling(stored, toggles), {
    ...stored,
    ...toggles,
  });
});
