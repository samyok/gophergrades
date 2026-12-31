const STORAGE_KEY = "downloadedChromeExtension";

/**
 * Whether the visitor has clicked the extension banner in this browser.
 * Reading storage throws in a browser set to block site data, and an
 * exception in an effect takes the whole page down.
 *
 * @param win the browser window
 */
export const extensionBannerDismissed = (win) => {
  try {
    return win.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    // A browser set to block site data throws on reading the property.
    return false;
  }
};

/**
 * Remembers that the visitor clicked the extension banner.
 *
 * @param win the browser window
 */
export const dismissExtensionBanner = (win) => {
  try {
    win.localStorage.setItem(STORAGE_KEY, "true");
  } catch {
    // Without storage the banner is back on the next page load.
  }
};
