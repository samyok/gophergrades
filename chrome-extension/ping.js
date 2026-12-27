// Answers the settings popup, so it can tell a page running this version of
// the extension from one left open through an update.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "ping") sendResponse(true);
});
