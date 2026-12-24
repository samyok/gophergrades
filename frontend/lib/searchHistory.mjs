/**
 * The address of the page at `href` with `search` as its `q` parameter, which
 * `useSearch` reads back when the visitor returns to the page. An empty
 * search removes the parameter.
 */
export const withSearchQuery = (href, search) => {
  const url = new URL(href);

  if (search) {
    url.searchParams.set("q", search);
  } else {
    url.searchParams.delete("q");
  }

  return url.pathname + url.search + url.hash;
};
