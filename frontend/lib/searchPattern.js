// Use with LIKE ... ESCAPE '\' so that % and _ in the search text match literally.
export const getSearchPattern = (search) =>
  `%${search.replace(/ /g, "").replace(/[\\%_]/g, "\\$&")}%`;
