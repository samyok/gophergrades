/**
 * Whether the page at `pathname` keeps its search in the query string. Only
 * the home page does: its search is part of what the server renders, and other
 * pages answer extra query keys with a redirect, so they keep it in the hash.
 */
export const searchInQuery = (pathname) => pathname === "/";

/**
 * The address of the page at `href` with `search` as its `q` parameter, which
 * `useSearch` reads back when the visitor returns to the page. An empty
 * search removes the parameter.
 */
export const withSearchQuery = (href, search) => {
  const url = new URL(href);
  const inQuery = searchInQuery(url.pathname);
  const params = inQuery
    ? url.searchParams
    : new URLSearchParams(url.hash.slice(1));

  if (search) {
    params.set("q", search);
  } else {
    params.delete("q");
  }

  if (!inQuery) {
    const hash = params.toString();
    url.hash = hash ? `#${hash}` : "";
  }

  return url.pathname + url.search + url.hash;
};

/**
 * The search kept in the hash of `asPath` by `withSearchQuery`, for pages
 * that do not keep it in the query string.
 */
export const searchInHash = (asPath) => {
  const hashStart = asPath.indexOf("#");
  if (hashStart === -1) return "";
  return new URLSearchParams(asPath.slice(hashStart + 1)).get("q") ?? "";
};
