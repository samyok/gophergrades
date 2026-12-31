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
// each write, refuses a write made while `failing` is set and keeps one made
// while `held` is set waiting for it.
const createStorage = (settings) => {
  const storage = { settings, failing: false, held: null, listeners: [] };
  storage.sync = {
    get: async (key, callback) => {
      await null;
      const data = { [key]: storage[key] };
      callback?.(data);
      return data;
    },
    set: async (items) => {
      const { failing, held } = storage;
      await held;
      if (failing) throw new Error("write refused");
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

// Opens the popup page on the storage and returns its checkboxes and a function
// that flips one of them.
const openPopup = async (storage) => {
  const changeListeners = {};
  const inputs = Object.keys(allOn).map((id) => ({
    id,
    checked: storage.settings[id],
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
    getElementById: (id) => inputs.find((input) => input.id === id) ?? element,
    querySelector: () => element,
    querySelectorAll: () => inputs,
  };
  vm.runInNewContext(popupScript, { chrome, document });
  await nextTurn();
  const toggle = (id, checked) => {
    const target = inputs.find((input) => input.id === id);
    target.checked = checked;
    changeListeners[id]({ target });
  };
  return { inputs, toggle };
};

test("two settings switched off in quick succession are both saved", async () => {
  const storage = createStorage(allOn);
  const { toggle } = await openPopup(storage);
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

test("a change keeps what another open settings page saved meanwhile", async () => {
  const storage = createStorage(allOn);
  const { toggle } = await openPopup(storage);
  const { toggle: toggleInOtherPage } = await openPopup(storage);
  toggleInOtherPage(MAP, false);
  toggle(GRAPHS, false);
  await nextTurn();
  toggle(CALENDAR, false);
  await nextTurn();
  assert.deepEqual(
    { ...storage.settings },
    { [GRAPHS]: false, [MAP]: false, [CALENDAR]: false }
  );
});

test("a change shows on the checkboxes of another open settings page", async () => {
  const storage = createStorage(allOn);
  const { toggle } = await openPopup(storage);
  const { inputs } = await openPopup(storage);
  toggle(GRAPHS, false);
  await nextTurn();
  assert.deepEqual(
    Object.fromEntries(inputs.map(({ id, checked }) => [id, checked])),
    { ...allOn, [GRAPHS]: false }
  );
});

test("the checkboxes show what is stored after two pages change a setting at once", async () => {
  const storage = createStorage(allOn);
  const { toggle } = await openPopup(storage);
  const { inputs, toggle: toggleLast } = await openPopup(storage);
  toggle(GRAPHS, false);
  toggle(GRAPHS, true);
  toggleLast(GRAPHS, false);
  toggleLast(MAP, false);
  await nextTurn();
  assert.deepEqual(
    Object.fromEntries(inputs.map(({ id, checked }) => [id, checked])),
    { ...storage.settings }
  );
});

const shown = (inputs) =>
  Object.fromEntries(inputs.map(({ id, checked }) => [id, checked]));

test("a change that could not be saved is put back on its checkbox", async () => {
  const storage = createStorage(allOn);
  const { inputs, toggle } = await openPopup(storage);
  storage.failing = true;
  toggle(GRAPHS, false);
  await nextTurn();
  assert.deepEqual(shown(inputs), allOn);
  assert.deepEqual({ ...storage.settings }, allOn);
});

test("a change that could not be saved is not saved with the next one", async () => {
  const storage = createStorage(allOn);
  const { inputs, toggle } = await openPopup(storage);
  storage.failing = true;
  toggle(GRAPHS, false);
  await nextTurn();
  storage.failing = false;
  toggle(MAP, false);
  await nextTurn();
  assert.deepEqual({ ...storage.settings }, { ...allOn, [MAP]: false });
  assert.deepEqual(shown(inputs), { ...storage.settings });
});

test("two changes that could not be saved are both put back", async () => {
  const storage = createStorage(allOn);
  const { inputs, toggle } = await openPopup(storage);
  storage.failing = true;
  toggle(GRAPHS, false);
  toggle(MAP, false);
  await nextTurn();
  assert.deepEqual(shown(inputs), allOn);
});

test("a change that could not be saved keeps what another page saved since", async () => {
  const storage = createStorage(allOn);
  const { inputs, toggle } = await openPopup(storage);
  const { toggle: toggleInOtherPage } = await openPopup(storage);
  toggleInOtherPage(MAP, false);
  await nextTurn();
  storage.failing = true;
  toggle(GRAPHS, false);
  await nextTurn();
  assert.deepEqual(shown(inputs), { ...allOn, [MAP]: false });
});

test("a change refused while an earlier one is still being saved is put back", async () => {
  const storage = createStorage(allOn);
  const { inputs, toggle } = await openPopup(storage);
  let release;
  storage.held = new Promise((resolve) => {
    release = resolve;
  });
  toggle(GRAPHS, false);
  storage.held = null;
  storage.failing = true;
  toggle(MAP, false);
  await nextTurn();
  storage.failing = false;
  release();
  await nextTurn();
  toggle(CALENDAR, false);
  await nextTurn();
  assert.deepEqual(
    { ...storage.settings },
    { ...allOn, [GRAPHS]: false, [CALENDAR]: false }
  );
  assert.deepEqual(shown(inputs), { ...storage.settings });
});

test("a change refused while an earlier one is still being saved keeps what another page saved since", async () => {
  const storage = createStorage(allOn);
  const { inputs, toggle } = await openPopup(storage);
  const { toggle: toggleInOtherPage } = await openPopup(storage);
  let release;
  storage.held = new Promise((resolve) => {
    release = resolve;
  });
  toggle(GRAPHS, false);
  storage.held = null;
  toggleInOtherPage(MAP, false);
  await nextTurn();
  storage.failing = true;
  toggle(CALENDAR, false);
  await nextTurn();
  assert.deepEqual(shown(inputs), { ...allOn, [GRAPHS]: false, [MAP]: false });
  storage.failing = false;
  toggle(CALENDAR, false);
  await nextTurn();
  assert.equal(storage.settings[MAP], false);
});

test("news of an earlier change does not undo the ones made since", async () => {
  const storage = createStorage(allOn);
  const { toggle } = await openPopup(storage);
  toggle(GRAPHS, false);
  toggle(GRAPHS, true);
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
  toggle(MAP, false);
  await nextTurn();
  assert.deepEqual({ ...storage.settings }, { ...allOn, [MAP]: false });
});
