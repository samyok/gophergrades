import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { historyEntryStore } from "./historyEntryStore.mjs";

beforeEach(() => {
  globalThis.window = { history: { state: { key: "first" } } };
});
afterEach(() => {
  delete globalThis.window;
});

test("a fresh history entry starts at the initial value", () => {
  const store = historyEntryStore("NONE");
  assert.equal(store.get(), "NONE");
  assert.equal(store.getOnServer(), "NONE");
});

test("a value is kept for the history entry it was set on", () => {
  const store = historyEntryStore("NONE");
  store.set("HIGHEST_GPA");
  assert.equal(store.get(), "HIGHEST_GPA");

  window.history.state = { key: "second" };
  assert.equal(store.get(), "NONE");

  // Back
  window.history.state = { key: "first" };
  assert.equal(store.get(), "HIGHEST_GPA");
});

test("setting a value tells subscribers until they unsubscribe", () => {
  const store = historyEntryStore(25);
  let calls = 0;
  const unsubscribe = store.subscribe(() => {
    calls += 1;
  });
  store.set(50);
  unsubscribe();
  store.set(75);
  assert.equal(calls, 1);
});
