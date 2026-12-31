const DAY = 60 * 60 * 24;

/**
 * How long a browser reuses a response without asking the CDN. The CDN
 * answers with the age of its own copy and the browser counts from that, so
 * this only saves requests while the CDN's copy is younger than it; a
 * deployment starts those copies over. It is also how long after a
 * deployment a returning visitor can still see the previous one's answer.
 */
export const BROWSER_MAX_AGE = DAY;

/**
 * Cache-Control for responses built from the grade database, which only
 * changes when a new deployment ships it: the browser reuses them for up to
 * a day, the CDN serves them for a week, then keeps serving the stale copy
 * for up to a month while it refreshes in the background. Set it on
 * successful responses only, so errors and 404s are never cached.
 */
export const DATA_CACHE_CONTROL = `public, max-age=${BROWSER_MAX_AGE}, s-maxage=${
  7 * DAY
}, stale-while-revalidate=${30 * DAY}`;
