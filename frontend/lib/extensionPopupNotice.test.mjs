import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const readExtensionFile = (path) =>
  readFileSync(
    new URL(`../../chrome-extension/${path}`, import.meta.url),
    "utf8"
  );

const popupScript = readExtensionFile("frontend/popup/popup.js");
const pingScript = readExtensionFile("ping.js");
const manifest = JSON.parse(readExtensionFile("manifest.json"));

// What a page running this version of the extension answers to a message.
const currentPageAnswer = (message) => {
  let onMessage;
  vm.runInNewContext(pingScript, {
    chrome: {
      runtime: {
        onMessage: {
          addListener: (listener) => {
            onMessage = listener;
          },
        },
      },
    },
  });
  let answer;
  onMessage(message, {}, (response) => {
    answer = response;
  });
  return answer;
};

// Opens the popup with the given tabs open, changes a setting and returns how
// the refresh notice is displayed. A tab left open through an update has no
// script that answers.
const noticeAfterChange = async (tabs, changes, areaName = "sync") => {
  const notice = { style: { display: "none" } };
  const other = { style: {}, addEventListener: () => {} };
  let settingsChanged;
  const chrome = {
    storage: {
      sync: { get: (key, callback) => callback({}), set: () => {} },
      onChanged: {
        addListener: (listener) => {
          settingsChanged = listener;
        },
      },
    },
    runtime: { getManifest: () => manifest },
    tabs: {
      query: async () => tabs,
      sendMessage: async (tabId, message) => {
        const { leftOpenThroughUpdate } = tabs.find((tab) => tab.id === tabId);
        if (leftOpenThroughUpdate)
          throw new Error("Receiving end does not exist");
        return currentPageAnswer(message);
      },
    },
  };
  const document = {
    getElementById: () => other,
    querySelector: (selector) => (selector === "#changes" ? notice : other),
    querySelectorAll: () => [],
  };
  vm.runInNewContext(popupScript, { chrome, console, document });
  await settingsChanged(changes, areaName);
  return notice.style.display;
};

const settingChange = { settings: { newValue: {} } };

test("no refresh notice when every open page hears the change", async () => {
  const tabs = [{ id: 1 }, { id: 2 }];
  assert.equal(await noticeAfterChange(tabs, settingChange), "none");
});

test("no refresh notice when no page is open", async () => {
  assert.equal(await noticeAfterChange([], settingChange), "none");
});

test("refresh notice when a page was left open through an update", async () => {
  const tabs = [{ id: 1 }, { id: 2, leftOpenThroughUpdate: true }];
  assert.equal(await noticeAfterChange(tabs, settingChange), "block");
});

test("no refresh notice for storage writes that are not settings", async () => {
  const tabs = [{ id: 1, leftOpenThroughUpdate: true }];
  assert.equal(await noticeAfterChange(tabs, { cal: {} }, "local"), "none");
});

test("every page with a content script also loads the script that answers", () => {
  manifest.content_scripts
    .filter((script) => script.js)
    .forEach((script) => {
      const hosts = new Set(script.matches);
      const answers = manifest.content_scripts.some(
        (other) =>
          other.js?.includes("ping.js") &&
          other.matches.some((match) => hosts.has(match))
      );
      assert.ok(answers, script.js.join(", "));
    });
});
