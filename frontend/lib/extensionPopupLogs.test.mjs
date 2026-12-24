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

// Runs the popup script as a signed-in user against a stubbed chrome API,
// signs in again and fires onSignInChanged. Returns everything it printed to
// the console and how often it asked chrome for the sign-in state.
const runSignedInPopup = () => {
  const logged = [];
  const print = (...args) => logged.push(JSON.stringify(args));
  const console = { log: print, info: print, debug: print, warn: print };
  let onSignInChanged;
  let authChecks = 0;
  const element = { style: {}, addEventListener: () => {} };
  const chrome = {
    storage: {
      sync: { get: (key, callback) => callback({}), set: () => {} },
      onChanged: { addListener: () => {} },
    },
    runtime: { getManifest: () => ({ version: "0.0.0" }) },
    identity: {
      getAuthToken: (options, callback) => {
        authChecks += 1;
        callback(TOKEN);
      },
      getProfileUserInfo: (callback) => callback(USER),
      onSignInChanged: {
        addListener: (listener) => {
          onSignInChanged = listener;
        },
      },
    },
  };
  const document = {
    getElementById: () => element,
    querySelector: () => element,
    querySelectorAll: () => [],
  };
  const context = vm.createContext({ chrome, console, document });
  vm.runInContext(popupScript, context);
  const checksOnOpen = authChecks;
  context.login();
  onSignInChanged(ACCOUNT, true);
  return { output: logged.join("\n"), checksOnOpen, authChecks };
};

test("the popup never prints the Google sign-in token", () => {
  assert.ok(!runSignedInPopup().output.includes(TOKEN));
});

test("the popup never prints the signed-in user's account info", () => {
  const { output } = runSignedInPopup();
  [USER.email, USER.id, ACCOUNT.id].forEach((value) => {
    assert.ok(!output.includes(value));
  });
});

test("the popup still checks the sign-in state on open and on changes", () => {
  const { checksOnOpen, authChecks } = runSignedInPopup();
  assert.equal(checksOnOpen, 1);
  // login() asks interactively then re-checks; onSignInChanged re-checks.
  assert.equal(authChecks, 4);
});
