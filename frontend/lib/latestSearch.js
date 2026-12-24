export const FAILED_SEARCH = Object.freeze({ success: false });

const isSearchResults = (body) =>
  body?.success === true &&
  ["classes", "professors", "departments"].every((key) =>
    Array.isArray(body.data?.[key])
  );

/**
 * Passes search responses on to `onResults` only while they answer the most
 * recently started query, and turns anything that is not a well-formed result
 * set into FAILED_SEARCH.
 */
export const createLatestSearch = (onResults) => {
  let latestQuery = null;

  const settle = (query, results) => {
    if (query === latestQuery) onResults(results);
  };

  return {
    start: (query) => {
      latestQuery = query;
    },
    resolve: (query, body) =>
      settle(query, isSearchResults(body) ? body : FAILED_SEARCH),
    reject: (query) => settle(query, FAILED_SEARCH),
  };
};
