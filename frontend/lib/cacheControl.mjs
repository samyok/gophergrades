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

/**
 * Wraps a page's getServerSideProps so that only a rendered page carries
 * DATA_CACHE_CONTROL; its redirects and not-found answers stay uncached.
 */
export const cacheSuccessfulPage = (getServerSideProps) => async (context) => {
  const result = await getServerSideProps(context);
  if ("props" in result) {
    context.res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  }
  return result;
};
