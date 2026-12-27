// Phones and tablets cannot install the extension from any of its stores.
const MOBILE = /android|iphone|ipad|ipod|mobile/;

// The browser whose extension store this visitor can install from, or null.
// Edge's user agent also contains "Chrome", so Edge is checked first.
export const detectExtensionBrowser = (userAgent) => {
  const ua = userAgent.toLowerCase();
  if (MOBILE.test(ua)) return null;
  if (ua.includes("firefox")) return "firefox";
  if (/\bedg(e)?\//.test(ua)) return "edge";
  if (ua.includes("chrome")) return "chrome";
  return null;
};
