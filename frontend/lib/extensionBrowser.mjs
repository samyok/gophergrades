// Phones and tablets cannot install the extension from any of its stores.
const MOBILE = /android|iphone|ipad|ipod|mobile/;

// A touch screen with no mouse: a phone or tablet whatever its user agent says,
// such as Android Chrome's "Desktop site", which sends a desktop Linux one.
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";

// The browser whose extension store this visitor can install from, or null.
// Edge's user agent also contains "Chrome", so Edge is checked first.
export const detectExtensionBrowser = (userAgent, isTouchOnly = false) => {
  const ua = userAgent.toLowerCase();
  if (isTouchOnly || MOBILE.test(ua)) return null;
  if (ua.includes("firefox")) return "firefox";
  if (/\bedg(e)?\//.test(ua)) return "edge";
  if (ua.includes("chrome")) return "chrome";
  return null;
};
