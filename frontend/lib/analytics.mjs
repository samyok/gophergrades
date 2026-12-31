// Set together with GA_API_SECRET where the site is hosted; without it the
// browser sends nothing.
const MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export const VISIT_URL = "/api/visit";

const AUTOMATED_BROWSER = /bot|crawl|spider|headless|lighthouse/i;

const seconds = () => Math.floor(Date.now() / 1000);

// Google Analytics' own formats: a random number and the time it was made
// for a visitor, the time it started for a session.
const newVisitorId = () =>
  `${Math.floor(Math.random() * 2 ** 31)}.${seconds()}`;
const newSessionId = () => `${seconds()}`;

const stored = (storage, key, create) => {
  const value = storage.getItem(key) ?? create();
  storage.setItem(key, value);
  return value;
};

/**
 * Sends a page view or a search to this site's own /api/visit, which passes
 * it to Google Analytics: no Google script is loaded, so an ad blocker does
 * not drop it, and a crawler that runs no JavaScript never sends it. The
 * visitor is a random id kept in this browser, the session one kept in this
 * tab.
 */
export const sendVisit = (
  name,
  params = {},
  win = window,
  enabled = Boolean(MEASUREMENT_ID)
) => {
  if (!enabled) return;
  if (win.navigator.webdriver) return;
  if (AUTOMATED_BROWSER.test(win.navigator.userAgent)) return;

  try {
    const body = {
      name,
      visitor: stored(win.localStorage, "visitor-id", newVisitorId),
      session: stored(win.sessionStorage, "session-id", newSessionId),
      location: win.location.href,
      referrer: win.document.referrer,
      ...params,
    };
    win
      .fetch(VISIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        // still delivered when the visitor leaves the page right away
        keepalive: true,
      })
      .catch(() => {});
  } catch {
    // storage is refused in some private modes: the visit goes uncounted
  }
};
