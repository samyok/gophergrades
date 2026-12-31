// Set in the host's environment; without it nothing is loaded or sent.
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export const gtagScriptUrl = (measurementId) =>
  `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
    measurementId
  )}`;

/** Google's standard tag: page views are sent by the tag itself. */
export const gtagInitScript = (measurementId) =>
  `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag("js", new Date());
gtag("config", ${JSON.stringify(measurementId)});`;

/**
 * Counts one search, sent from the browser: most /api/search answers come
 * from the CDN's cache, so the server never sees them.
 */
export const trackSearch = (text, win = window) => {
  win.gtag?.("event", "search", { search_term: text });
};
