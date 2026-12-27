// Phones and tablets cannot install the extension from any of its stores.
const MOBILE = /android|iphone|ipad|ipod|mobile/;
const DESKTOP_LINUX = /x11; linux/;

// A touch screen with no mouse. With a desktop Linux user agent that is an
// Android browser's "Desktop site"; a Windows tablet can still install.
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";

// The browser whose extension store this visitor can install from, or null.
// Edge's user agent also contains "Chrome", so Edge is checked first.
export const detectExtensionBrowser = (userAgent, isTouchOnly = false) => {
  const ua = userAgent.toLowerCase();
  if (MOBILE.test(ua)) return null;
  if (isTouchOnly && DESKTOP_LINUX.test(ua)) return null;
  if (ua.includes("firefox")) return "firefox";
  if (/\bedg(e)?\//.test(ua)) return "edge";
  if (ua.includes("chrome")) return "chrome";
  return null;
};
