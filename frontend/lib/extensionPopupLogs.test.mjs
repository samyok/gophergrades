import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const popupScript = readFileSync(
  new URL("../../chrome-extension/frontend/popup/popup.js", import.meta.url),
  "utf8"
);

// The popup only shows settings: it has no reason to read the Google sign-in
// token or account, which it used to print to the console.
test("the popup never reads the user's Google identity", () => {
  const element = { style: {}, addEventListener: () => {} };
  const chrome = {
    storage: {
      sync: { get: (key, callback) => callback({}), set: () => {} },
      onChanged: { addListener: () => {} },
    },
    runtime: {
      getManifest: () => ({ version: "0.0.0", content_scripts: [] }),
    },
    tabs: { query: async () => [] },
    get identity() {
      throw new Error("popup.js read chrome.identity");
    },
  };
  const document = {
    getElementById: () => element,
    querySelector: () => element,
    querySelectorAll: () => [],
  };
  vm.runInNewContext(popupScript, { chrome, console, document });
});
