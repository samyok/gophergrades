export const getSearchUrl = (text) =>
  `/api/search?q=${encodeURIComponent(text)}`;
