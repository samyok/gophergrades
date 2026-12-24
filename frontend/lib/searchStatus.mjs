/**
 * What a screen reader is told about a search: that it is loading, or how
 * many results are listed (the search returns its best matches, not every
 * one). A failed search says nothing here; the error has its own alert.
 */
export const searchStatusMessage = (searchResults) => {
  if (searchResults === null) return "Loading results";
  if (!searchResults.success) return "";

  const { departments, classes, professors } = searchResults.data;
  const count = departments.length + classes.length + professors.length;
  if (count === 0) return "No results found.";
  return count === 1 ? "Showing 1 result." : `Showing ${count} results.`;
};
