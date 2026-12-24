// Edge's user agent also contains "Chrome", so Edge is checked first.
export const detectExtensionBrowser = (userAgent) => {
  const ua = userAgent.toLowerCase();
  if (ua.includes("firefox")) return "firefox";
  if (/\bedg(e|a|ios)?\//.test(ua)) return "edge";
  if (ua.includes("chrome")) return "chrome";
  return null;
};
