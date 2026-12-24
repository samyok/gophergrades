export const FAILED_SEARCH = Object.freeze({ success: false });

const isSearchResults = (body) =>
  body?.success === true &&
  ["classes", "professors", "departments"].every((key) =>
    Array.isArray(body.data?.[key])
  );

/**
 * `start()` returns the function that settles that request: it passes the
 * response body on to `onResults` unless a later request was started or the
 * search was cancelled, and turns anything that is not a well-formed result
 * set (including the `null` of a request that threw) into FAILED_SEARCH.
 */
export const createLatestSearch = (onResults) => {
  let latestRequest = 0;

  const cancel = () => {
    latestRequest += 1;
  };

  const start = () => {
    cancel();
    const request = latestRequest;

    return (body) => {
      if (request === latestRequest) {
        onResults(isSearchResults(body) ? body : FAILED_SEARCH);
      }
    };
  };

  return { start, cancel };
};
