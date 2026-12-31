import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dismissExtensionBanner,
  extensionBannerDismissed,
} from "./extensionBannerDismissal.mjs";

const windowWithStorage = () => {
  const stored = new Map();
  return {
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  };
};

// Chrome with site data blocked: reading the property itself throws.
const windowWithBlockedStorage = () => ({
  get localStorage() {
    throw new DOMException(
      "Failed to read the 'localStorage' property from 'Window': Access is denied for this document.",
      "SecurityError"
    );
  },
});

// Storage that can be read but not written, such as one that is full.
const windowWithFullStorage = () => ({
  localStorage: {
    getItem: () => null,
    setItem: () => {
      throw new DOMException(
        "The quota has been exceeded.",
        "QuotaExceededError"
      );
    },
  },
});

test("the banner is not dismissed until it is clicked", () => {
  assert.equal(extensionBannerDismissed(windowWithStorage()), false);
});

test("a clicked banner stays dismissed", () => {
  const win = windowWithStorage();
  dismissExtensionBanner(win);
  assert.equal(extensionBannerDismissed(win), true);
});

test("the banner is not dismissed when the browser blocks storage", () => {
  assert.equal(extensionBannerDismissed(windowWithBlockedStorage()), false);
});

test("clicking the banner does not throw when the browser blocks storage", () => {
  assert.doesNotThrow(() => dismissExtensionBanner(windowWithBlockedStorage()));
});

test("clicking the banner does not throw when storage cannot be written", () => {
  const win = windowWithFullStorage();
  assert.doesNotThrow(() => dismissExtensionBanner(win));
  assert.equal(extensionBannerDismissed(win), false);
});
