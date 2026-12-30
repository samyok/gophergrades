import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import vm from "node:vm";
import { readExtensionScript } from "./extensionScript.mjs";

const popupScript = readExtensionScript("frontend/popup/popup.js");

const GRAPHS = "sb:displayGraphsInline";
const MAP = "sb:showMapOfClasses";
const CALENDAR = "myu:addToCalendarButton";
const allOn = { [GRAPHS]: true, [MAP]: true, [CALENDAR]: true };

// A stand-in for the browser's synced storage, shared by every page opened on
// it: it answers after the calling code has returned, tells every page about
// each write, and refuses writes while `failing` is set.
const createStorage = (settings) => {
  const storage = { settings, failing: false, listeners: [] };
  storage.sync = {
    get: async (key, callback) => {
      await null;
      const data = { [key]: storage[key] };
      callback?.(data);
      return data;
    },
    set: async (items) => {
      await null;
      if (storage.failing) return;
      const change = { oldValue: storage.settings, newValue: items.settings };
      Object.assign(storage, items);
      storage.listeners.forEach((listener) =>
        listener({ settings: change }, "sync")
      );
    },
  };
  storage.onChanged = {
    addListener: (listener) => storage.listeners.push(listener),
  };
  return storage;
};

// Opens the popup page on the storage and returns a function that flips one
// of its checkboxes.
const openPopup = async (storage) => {
  const changeListeners = {};
  const inputs = Object.keys(allOn).map((id) => ({
    addEventListener: (type, listener) => {
      changeListeners[id] = listener;
    },
  }));
  const element = { style: {} };
  const chrome = {
    storage,
    runtime: { getManifest: () => ({ version: "0.0.0" }) },
  };
  const document = {
    getElementById: () => element,
    querySelector: () => element,
    querySelectorAll: () => inputs,
  };
  vm.runInNewContext(popupScript, { chrome, document });
  await nextTurn();
  return (id, checked) => changeListeners[id]({ target: { id, checked } });
};

test("two settings switched off in quick succession are both saved", async () => {
  const storage = createStorage(allOn);
  const toggle = await openPopup(storage);
  toggle(GRAPHS, false);
  toggle(MAP, false);
  await nextTurn();
  assert.deepEqual(
    { ...storage.settings },
    {
      ...allOn,
      [GRAPHS]: false,
      [MAP]: false,
    }
  );
});

test("a change keeps what another open settings page saved", async () => {
  const storage = createStorage(allOn);
  const toggle = await openPopup(storage);
  const toggleInOtherPage = await openPopup(storage);
  toggle(GRAPHS, false);
  await nextTurn();
  toggleInOtherPage(MAP, false);
  await nextTurn();
  assert.deepEqual(
    { ...storage.settings },
    {
      ...allOn,
      [GRAPHS]: false,
      [MAP]: false,
    }
  );
});

test("a change that could not be saved is saved with the next one", async () => {
  const storage = createStorage(allOn);
  const toggle = await openPopup(storage);
  storage.failing = true;
  toggle(GRAPHS, false);
  await nextTurn();
  storage.failing = false;
  toggle(MAP, false);
  await nextTurn();
  assert.deepEqual(
    { ...storage.settings },
    {
      ...allOn,
      [GRAPHS]: false,
      [MAP]: false,
    }
  );
});

test("news of an earlier change does not undo the ones made since", async () => {
  const storage = createStorage(allOn);
  const toggle = await openPopup(storage);
  toggle(GRAPHS, false);
  toggle(MAP, false);
  storage.listeners.forEach((listener) =>
    listener(
      {
        settings: {
          oldValue: allOn,
          newValue: { ...allOn, [GRAPHS]: false },
        },
      },
      "sync"
    )
  );
  toggle(CALENDAR, false);
  await nextTurn();
  assert.deepEqual(
    { ...storage.settings },
    { [GRAPHS]: false, [MAP]: false, [CALENDAR]: false }
  );
});
