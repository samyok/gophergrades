/**
 * Parses a JSON column. A value that parses to something falsy gives
 * `fallback`; one that is not JSON gives `fallback` when it is truthy and
 * the original string otherwise.
 */
export const tryJSONParse = (str, fallback) => {
  try {
    return JSON.parse(str) || fallback;
  } catch (e) {
    return fallback || str;
  }
};
