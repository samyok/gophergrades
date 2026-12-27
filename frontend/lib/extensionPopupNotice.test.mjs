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

const settled = async () => {
  for (let i = 0; i < 50; i++) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
  }
};

// Opens the popup with the given tabs open and returns how the refresh notice
// is displayed, after the storage change if one is given. A tab may be
// `leftOpenThroughUpdate` (no script that answers), `closed`, or have a
// `status`; a "loading" tab finishes once it has been looked up, unless it is
// `stuck`.
const openPopup = async (tabs, change) => {
  const page = { tabQueries: 0 };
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
      query: async () => {
        page.tabQueries += 1;
        return tabs;
      },
      get: async (tabId) => {
        const tab = tabs.find(({ id }) => id === tabId);
        if (tab.closed) throw new Error("No tab with id");
        const { status = "complete" } = tab;
        if (status === "loading" && !tab.stuck) tab.status = "complete";
        return { status };
      },
      sendMessage: async (tabId, message) => {
        const { leftOpenThroughUpdate, status = "complete" } = tabs.find(
          ({ id }) => id === tabId
        );
        if (leftOpenThroughUpdate || status !== "complete") {
          throw new Error("Receiving end does not exist");
        }
        return currentPageAnswer(message);
      },
    },
  };
  const document = {
    getElementById: () => other,
    querySelector: (selector) => (selector === "#changes" ? notice : other),
    querySelectorAll: () => [],
  };
  vm.runInNewContext(popupScript, {
    chrome,
    console,
    document,
    setTimeout: (callback) => {
      setImmediate(() => callback());
    },
  });
  await settled();
  if (change) {
    notice.style.display = "none";
    const queriesBefore = page.tabQueries;
    settingsChanged(change.changes, change.areaName);
    await settled();
    page.checkedAgain = page.tabQueries > queriesBefore;
  }
  page.notice = notice.style.display;
  return page;
};

const settingChange = {
  changes: { settings: { newValue: {} } },
  areaName: "sync",
};
const staleTab = { id: 2, leftOpenThroughUpdate: true };

test("no refresh notice when every open page hears the change", async () => {
  const page = await openPopup([{ id: 1 }, { id: 3 }], settingChange);
  assert.equal(page.notice, "none");
});

test("no refresh notice when no page is open", async () => {
  assert.equal((await openPopup([], settingChange)).notice, "none");
});

test("refresh notice when a page was left open through an update", async () => {
  const page = await openPopup([{ id: 1 }, { ...staleTab }], settingChange);
  assert.equal(page.notice, "block");
});

test("refresh notice on opening the popup, before any change", async () => {
  assert.equal((await openPopup([{ ...staleTab }])).notice, "block");
  assert.equal((await openPopup([{ id: 1 }])).notice, "none");
});

test("no refresh notice for a page that answers once it has loaded", async () => {
  const page = await openPopup([{ id: 1, status: "loading" }]);
  assert.equal(page.notice, "none");
});

test("refresh notice when a page left open through an update is still loading", async () => {
  const page = await openPopup([{ ...staleTab, status: "loading" }]);
  assert.equal(page.notice, "block");
});

test("a page that never finishes loading does not hold back the notice", async () => {
  const tabs = [{ id: 1, status: "loading", stuck: true }, { ...staleTab }];
  assert.equal((await openPopup(tabs)).notice, "block");
});

test("no refresh notice for a tab that was never loaded", async () => {
  const page = await openPopup([{ id: 1, status: "unloaded" }]);
  assert.equal(page.notice, "none");
});

test("no refresh notice for a page closed before it answered", async () => {
  const page = await openPopup([{ ...staleTab, closed: true }]);
  assert.equal(page.notice, "none");
});

test("storage writes that are not settings do not ask the pages again", async () => {
  const page = await openPopup([{ id: 1 }], {
    changes: { cal: {} },
    areaName: "local",
  });
  assert.equal(page.checkedAgain, false);
  assert.equal(
    (await openPopup([{ id: 1 }], settingChange)).checkedAgain,
    true
  );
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
