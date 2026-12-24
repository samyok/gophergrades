import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const popupScript = readFileSync(
  new URL("../../chrome-extension/frontend/popup/popup.js", import.meta.url),
  "utf8"
);

const TOKEN = "ya29.FAKE-GOOGLE-OAUTH-TOKEN";
const USER = { email: "student@umn.edu", id: "fake-profile-id" };
const ACCOUNT = { id: "fake-account-id" };

// Runs the popup script as a signed-in user against a stubbed chrome API and
// returns everything it printed to the console.
const runSignedInPopup = () => {
  const logged = [];
  const print = (...args) => logged.push(JSON.stringify(args));
  const console = { log: print, info: print, debug: print, warn: print };
  const element = { style: {}, addEventListener: () => {} };
  const chrome = {
    storage: {
      sync: { get: (key, callback) => callback({}), set: () => {} },
      onChanged: { addListener: () => {} },
    },
    runtime: { getManifest: () => ({ version: "0.0.0" }) },
    identity: {
      getAuthToken: (options, callback) => callback(TOKEN),
      getProfileUserInfo: (callback) => callback(USER),
      onSignInChanged: { addListener: (listener) => listener(ACCOUNT, true) },
    },
  };
  const document = {
    getElementById: () => element,
    querySelector: () => element,
    querySelectorAll: () => [],
  };
  vm.runInNewContext(popupScript, { chrome, console, document });
  return logged.join("\n");
};

test("the popup never prints the Google sign-in token", () => {
  assert.ok(!runSignedInPopup().includes(TOKEN));
});

test("the popup never prints the signed-in user's account info", () => {
  const output = runSignedInPopup();
  [USER.email, USER.id, ACCOUNT.id].forEach((value) => {
    assert.ok(!output.includes(value));
  });
});
