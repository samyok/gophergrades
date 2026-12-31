const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/**
 * How long a browser reuses a cached response without asking the CDN. Short
 * next to the CDN lifetimes because a deployment clears the CDN's copies but
 * not a visitor's: a returning visitor may see the previous deployment's
 * answer for up to this long.
 */
export const BROWSER_MAX_AGE = HOUR;

/**
 * Cache-Control for responses built from the grade database, which only
 * changes when a new deployment ships it: the browser reuses them for an
 * hour, the CDN serves them for a week, then keeps serving the stale copy
 * for up to a month while it refreshes in the background. Set it on
 * successful responses only, so errors and 404s are never cached.
 */
export const DATA_CACHE_CONTROL = `public, max-age=${BROWSER_MAX_AGE}, s-maxage=${
  7 * DAY
}, stale-while-revalidate=${30 * DAY}`;
