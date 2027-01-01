import { AUTOMATED_BROWSER, SESSION_IDLE_SECONDS } from "./analytics.mjs";

const COLLECT_URL = "https://www.google-analytics.com/mp/collect";

// "engagement" is this site's own: time in focus left untold when a page is
// hidden or left. Google Analytics reserves its own name for it.
const EVENT_NAMES = ["page_view", "search", "engagement"];

// Google Analytics keeps at most this much of a parameter's value.
const MAX_LOCATION = 500;
const MAX_TITLE = 300;
const MAX_REFERRER = 420;
const MAX_SEARCH_TERM = 100;

// A session ends when this long passes between two of its events.
const MAX_ENGAGEMENT = SESSION_IDLE_SECONDS * 1000;

const text = (value, max) =>
  typeof value === "string" && value ? value.slice(0, max) : undefined;

const header = (req, name) => {
  const value = req.headers[name];
  return typeof value === "string" && value ? value : undefined;
};

// Vercel percent-encodes the city's name.
const cityName = (encoded) => {
  try {
    return encoded && decodeURIComponent(encoded);
  } catch {
    return undefined;
  }
};

// Where Vercel places the visitor, so that their address is not passed on.
const userLocation = (req) => {
  const country = header(req, "x-vercel-ip-country");
  if (!country) return undefined;
  const region = header(req, "x-vercel-ip-country-region");
  const city = cityName(header(req, "x-vercel-ip-city"));
  return {
    country_id: country,
    ...(region && { region_id: `${country}-${region}` }),
    ...(city && { city }),
  };
};

/**
 * What Google Analytics' Measurement Protocol is sent for a visit reported
 * by the browser, or null for a body `sendVisit` could not have written.
 */
export const measurementPayload = (req) => {
  const {
    name,
    visitor,
    session,
    location,
    title,
    referrer,
    engagement = 0,
    engaged,
    search_term: term,
  } = req.body ?? {};

  if (!EVENT_NAMES.includes(name)) return null;
  if (typeof visitor !== "string" || !/^\d{1,10}\.\d{1,10}$/.test(visitor)) {
    return null;
  }
  if (typeof session !== "string" || !/^\d{1,10}$/.test(session)) return null;
  const pageLocation = text(location, MAX_LOCATION);
  if (!pageLocation) return null;
  if (!Number.isSafeInteger(engagement) || engagement < 0) return null;
  const searchTerm = text(term, MAX_SEARCH_TERM);
  if (name === "search" && !searchTerm) return null;

  const pageTitle = text(title, MAX_TITLE);
  const pageReferrer = text(referrer, MAX_REFERRER);
  const userAgent = header(req, "user-agent");
  const visitorLocation = userLocation(req);

  return {
    client_id: visitor,
    ...(userAgent && { user_agent: userAgent }),
    ...(visitorLocation && { user_location: visitorLocation }),
    events: [
      {
        name,
        params: {
          session_id: session,
          // the time since the event before; without any, as on the first page
          // of a session, Google Analytics does not count the visitor as active
          engagement_time_msec: Math.min(
            Math.max(engagement, 1),
            MAX_ENGAGEMENT
          ),
          page_location: pageLocation,
          ...(pageTitle && { page_title: pageTitle }),
          ...(pageReferrer && { page_referrer: pageReferrer }),
          ...(name === "search" && { search_term: searchTerm }),
        },
      },
      // the session's second page view or tenth second in focus, told once:
      // Google Analytics finds no engaged sessions itself without its script
      ...(engaged === true
        ? [
            {
              name: "engaged_session",
              params: { session_id: session, page_location: pageLocation },
            },
          ]
        : []),
    ],
  };
};

/** The /api/visit handler, given the property to report to. */
export const createVisitHandler =
  ({ measurementId, apiSecret, fetch: send = fetch }) =>
  async (req, res) => {
    const payload = measurementPayload(req);

    if (!payload) {
      res.status(400).end();
      return;
    }

    if (AUTOMATED_BROWSER.test(header(req, "user-agent") ?? "")) {
      // a crawler that ran the page's JavaScript is not a visitor
      res.status(204).end();
      return;
    }

    if (!measurementId || !apiSecret) {
      // 503 - this deployment has nowhere to send visits
      res.status(503).end();
      return;
    }

    const url = `${COLLECT_URL}?${new URLSearchParams({
      measurement_id: measurementId,
      api_secret: apiSecret,
    })}`;

    try {
      const sent = await send(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      // 502 - Google Analytics did not take the visit
      res.status(sent.ok ? 204 : 502).end();
    } catch {
      res.status(502).end();
    }
  };
