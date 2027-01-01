// Set together with GA_API_SECRET where the site is hosted; without it the
// browser sends nothing.
const MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export const VISIT_URL = "/api/visit";

// A user agent that says it is not a person's browser: crawlers, link
// previews, page testers and HTTP libraries. Some crawlers run the page's
// JavaScript, so /api/visit tests the header of what reaches it as well.
export const AUTOMATED_BROWSER = new RegExp(
  [
    "bot|crawl|spider|slurp|archiver|headless|lighthouse|phantomjs",
    // Google's fetchers without "bot" in their name, as in GoogleOther,
    // Google-Read-Aloud, Google-InspectionTool and Mediapartners-Google
    "googleother|google-|-google",
    "facebookexternalhit|meta-external|bingpreview",
    // pages fetched for an AI assistant's answer
    "chatgpt-user|claude-user|perplexity-user",
    "curl|wget|python|go-http-client|node-fetch|axios|scrapy|httrack",
  ].join("|"),
  "i"
);

// Whether visits in this window are counted. A page inside a frame is a card
// the extension embeds, many to a page, and is not.
const isCounted = (win, enabled) =>
  enabled &&
  !win.navigator.webdriver &&
  !AUTOMATED_BROWSER.test(win.navigator.userAgent) &&
  win.self === win.top;

const seconds = () => Math.floor(Date.now() / 1000);

// Google Analytics' own formats: a random number and the time it was made
// for a visitor, the time it started for a session.
const newVisitorId = () =>
  `${Math.floor(Math.random() * 2 ** 31)}.${seconds()}`;
const newSessionId = () => `${seconds()}`;

// Google Analytics ends a session after this long without activity.
export const SESSION_IDLE_SECONDS = 30 * 60;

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

// The tab's session, unless it has ended.
const currentSession = (storage) => {
  const idle = seconds() - Number(storage.getItem("session-seen"));
  return idle < SESSION_IDLE_SECONDS ? storage.getItem("session-id") : null;
};

const sessionId = (storage) => {
  const current = currentSession(storage);
  const id = current ?? newSessionId();
  // time engaged is told since the event before in the same session
  if (!current) {
    storage.setItem("engaged-ms", "0");
    storage.setItem("session-views", "0");
    storage.setItem("session-focused-ms", "0");
    storage.setItem("session-engaged", "");
  }
  storage.setItem("session-id", id);
  storage.setItem("session-seen", `${seconds()}`);
  return id;
};

const isInFocus = ({ document }) =>
  document.visibilityState === "visible" && document.hasFocus();

// Since when each window has been in focus and not yet added to the tab's
// engaged time; a window out of focus has no entry.
const focusedSince = new WeakMap();

const addEngagement = (win, inFocus) => {
  const now = win.performance.now();
  if (focusedSince.has(win)) {
    const storage = kept(win, () => win.sessionStorage);
    const engaged =
      Number(storage.getItem("engaged-ms")) + now - focusedSince.get(win);
    storage.setItem("engaged-ms", `${engaged}`);
  }
  if (inFocus) focusedSince.set(win, now);
  else focusedSince.delete(win);
};

// What Google Analytics calls an engaged session: one with a second page view
// or this long in focus. It only finds them itself where its own script runs.
const ENGAGED_SESSION_VIEWS = 2;
const ENGAGED_SESSION_MS = 10_000;

// The tab's session's page views and time in focus, with an event's added.
const sessionProgress = (tab, name, engagement) => ({
  views: Number(tab.getItem("session-views")) + (name === "page_view" ? 1 : 0),
  focused: Number(tab.getItem("session-focused-ms")) + engagement,
});

const isEngaged = ({ views, focused }) =>
  views >= ENGAGED_SESSION_VIEWS || focused >= ENGAGED_SESSION_MS;

// Whether this event is the one to tell that its session is engaged: the
// first to find it so. It is told with the event, not in a request of its own.
const tellsEngagedSession = (tab, name, engagement) => {
  if (tab.getItem("session-engaged")) return false;
  const progress = sessionProgress(tab, name, engagement);
  tab.setItem("session-views", `${progress.views}`);
  tab.setItem("session-focused-ms", `${progress.focused}`);
  if (!isEngaged(progress)) return false;
  tab.setItem("session-engaged", "1");
  return true;
};

const send = (win, name, params) => {
  const tab = kept(win, () => win.sessionStorage);
  addEngagement(win, focusedSince.has(win));
  const session = sessionId(tab);
  const engagement = Math.round(Number(tab.getItem("engaged-ms")));
  tab.setItem("engaged-ms", "0");
  const engaged = tellsEngagedSession(tab, name, engagement);

  const body = {
    name,
    visitor: visitorId(kept(win, () => win.localStorage)),
    session,
    location: win.location.href,
    title: win.document.title,
    referrer: win.document.referrer,
    engagement,
    ...(engaged && { engaged }),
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

// Less time in focus than this is not worth a request of its own: it waits
// for the next event, as does what is left over right after one is sent.
const MIN_ENGAGEMENT_MS = 1000;

// Tells the time in focus that no event has told yet, which no later event
// may come to tell. Nothing is sent for a session that has ended.
const sendEngagement = (win) => {
  const tab = kept(win, () => win.sessionStorage);
  const untold = Number(tab.getItem("engaged-ms"));
  // little time is still told when it is what makes the session engaged
  const engages =
    !tab.getItem("session-engaged") &&
    Number(tab.getItem("session-focused-ms")) + Math.round(untold) >=
      ENGAGED_SESSION_MS;
  if (untold < MIN_ENGAGEMENT_MS && !engages) return;
  if (currentSession(tab) === null) return;
  send(win, "engagement");
};

const FOCUS_EVENTS = ["focus", "blur", "pageshow", "pagehide"];

/**
 * Measures the time the page is in focus, which is what Google Analytics
 * calls engagement. `sendVisit` reports it with each event, and what is left
 * when the page is hidden or left is sent then as an event of its own, since
 * the visit's last page has no event after it.
 *
 * @returns a function that stops measuring
 */
export const trackEngagement = (
  win = window,
  enabled = Boolean(MEASUREMENT_ID)
) => {
  if (!isCounted(win, enabled)) return () => {};
  // a window losing focus can still say it has it while it tells so
  const update = ({ type }) => {
    addEngagement(
      win,
      type !== "blur" && type !== "pagehide" && isInFocus(win)
    );
    if (type === "pagehide" || win.document.visibilityState === "hidden") {
      sendEngagement(win);
    }
  };
  addEngagement(win, isInFocus(win));
  FOCUS_EVENTS.forEach((type) => win.addEventListener(type, update));
  win.document.addEventListener("visibilitychange", update);
  return () => {
    addEngagement(win, false);
    FOCUS_EVENTS.forEach((type) => win.removeEventListener(type, update));
    win.document.removeEventListener("visibilitychange", update);
  };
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
  if (!isCounted(win, enabled)) return;

  send(win, name, params);
};
