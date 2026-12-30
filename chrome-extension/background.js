// Chrome's service worker loads the shared settings here; Firefox's background
// page lists settings.js in its manifest instead.
if (typeof importScripts === "function") importScripts("settings.js");

chrome.omnibox.onInputEntered.addListener((text, disposition) => {
  const url = "https://umn.lol/?ref=omni&q=" + encodeURIComponent(text);
  if (disposition === "newForegroundTab") chrome.tabs.create({ url });
  else if (disposition === "newBackgroundTab")
    chrome.tabs.create({ url, active: false });
  else chrome.tabs.update({ url });
});

const RuntimeMessages = {
  openCalendarTab: async (request) => {
    await chrome.storage.local.set({ cal: request.data });

    await chrome.tabs.create({
      url: chrome.runtime.getURL("frontend/gcal/add.html"),
    });
  },
};

chrome.runtime.onMessage.addListener((request) => {
  const type = request?.type;
  if (!Object.hasOwn(RuntimeMessages, type)) return;
  RuntimeMessages[type](request);
});

chrome.runtime.onInstalled.addListener(async () => {
  // onInstalled also fires on updates: keep what the user already chose.
  const { settings: storedSettings } = await chrome.storage.sync.get(
    "settings"
  );
  await chrome.storage.sync.set({
    settings: withDefaultSettings(storedSettings),
  });
});
