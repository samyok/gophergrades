import { hideInPrint } from "./printStyles.mjs";

// A touch screen with no mouse. With a desktop Linux user agent that is an
// Android browser's "Desktop site"; a Windows tablet can still install.
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";

export const EXTENSION_BROWSERS = ["chrome", "edge", "firefox"];

// The browser whose extension store this visitor can install from, or null.
// Edge's user agent also contains "Chrome", so Edge is checked first.
// Self-contained: `extensionBrowserScript` inlines its source into the page.
export const detectExtensionBrowser = (userAgent, isTouchOnly = false) => {
  const ua = userAgent.toLowerCase();
  // Phones and tablets cannot install the extension from any of its stores.
  if (/android|iphone|ipad|ipod|mobile/.test(ua)) return null;
  if (isTouchOnly && /x11; linux/.test(ua)) return null;
  if (ua.includes("firefox")) return "firefox";
  if (/\bedg(e)?\//.test(ua)) return "edge";
  if (ua.includes("chrome")) return "chrome";
  return null;
};

/**
 * Pages are static HTML, which cannot know the visitor's browser, and a
 * banner added once the page is interactive pushes the content under it.
 * `extensionBrowserScript` names the browser on <html> before the first
 * paint, so the banners already in the HTML are laid out from the start:
 * `extensionBannerDisplay` shows the one for that browser, if any.
 */
const EXTENSION_BROWSER_ATTRIBUTE = "data-extension-browser";

export const extensionBrowserScript = `(function(){var browser=(${detectExtensionBrowser})(navigator.userAgent,matchMedia("${TOUCH_ONLY_QUERY}").matches);if(browser)document.documentElement.setAttribute("${EXTENSION_BROWSER_ATTRIBUTE}",browser)})()`;

export const extensionBannerDisplay = (browser, display) => ({
  display: "none",
  [`html[${EXTENSION_BROWSER_ATTRIBUTE}="${browser}"] &`]: {
    display,
    ...hideInPrint,
  },
});
