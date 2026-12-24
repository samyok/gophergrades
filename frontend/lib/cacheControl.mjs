const DAY = 60 * 60 * 24;

/**
 * Cache-Control for responses built from the grade database, which only
 * changes when a new deployment ships it: the CDN serves them for a week,
 * then keeps serving the stale copy for up to a month while it refreshes
 * in the background. Set it on successful responses only, so errors and
 * 404s are never cached.
 */
export const DATA_CACHE_CONTROL = `public, s-maxage=${
  7 * DAY
}, stale-while-revalidate=${30 * DAY}`;
