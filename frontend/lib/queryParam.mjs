/**
 * Next.js gives a query parameter repeated in the URL (`?q=a&q=b`) as an
 * array. Returns its first value, so callers always get a string.
 */
export const firstQueryValue = (value) =>
  Array.isArray(value) ? value[0] : value;
