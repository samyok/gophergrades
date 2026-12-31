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

// Google Analytics ends a session after this long without activity.
const SESSION_IDLE_SECONDS = 30 * 60;

// What storage refuses to keep is kept with the page instead, so that a
// browser that blocks storage, or stops taking writes when full, is still
// counted: there the ids last until the page is left.
const refusedItems = new WeakMap();

const kept = (win, getStorage) => {
  if (!refusedItems.has(win)) refusedItems.set(win, new Map());
  const refused = refusedItems.get(win);
  const stored = (key) => {
    try {
      return getStorage().getItem(key);
    } catch {
      return null;
    }
  };
  return {
    getItem: (key) => refused.get(key) ?? stored(key),
    setItem: (key, value) => {
      try {
        getStorage().setItem(key, value);
        refused.delete(key);
      } catch {
        refused.set(key, value);
      }
    },
  };
};

const visitorId = (storage) => {
  const id = storage.getItem("visitor-id") ?? newVisitorId();
  storage.setItem("visitor-id", id);
  return id;
};

const sessionId = (storage) => {
  const idle = seconds() - Number(storage.getItem("session-seen"));
  const current =
    idle < SESSION_IDLE_SECONDS ? storage.getItem("session-id") : null;
  const id = current ?? newSessionId();
  storage.setItem("session-id", id);
  storage.setItem("session-seen", `${seconds()}`);
  return id;
};

/**
 * Sends a page view or a search to this site's own /api/visit, which passes
 * it to Google Analytics: no Google script is loaded, so an ad blocker does
 * not drop it, and a crawler that runs no JavaScript never sends it. The
 * visitor is a random id kept in this browser, the session one kept in this
 * tab. A page inside a frame is a card the extension embeds, many to a page,
 * and sends nothing.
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
  if (win.self !== win.top) return;

  const body = {
    name,
    visitor: visitorId(kept(win, () => win.localStorage)),
    session: sessionId(kept(win, () => win.sessionStorage)),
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
};
