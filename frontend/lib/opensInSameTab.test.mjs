import assert from "node:assert/strict";
import { test } from "node:test";
import { opensInSameTab } from "./opensInSameTab.mjs";

const click = (overrides = {}) => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...overrides,
});

test("a plain left click navigates the current tab", () => {
  assert.equal(opensInSameTab(click()), true);
});

test("Cmd/Ctrl-click opens a new tab", () => {
  assert.equal(opensInSameTab(click({ metaKey: true })), false);
  assert.equal(opensInSameTab(click({ ctrlKey: true })), false);
});

test("Shift-click opens a new window and Alt-click downloads", () => {
  assert.equal(opensInSameTab(click({ shiftKey: true })), false);
  assert.equal(opensInSameTab(click({ altKey: true })), false);
});

test("a middle click opens a new tab", () => {
  assert.equal(opensInSameTab(click({ button: 1 })), false);
});
