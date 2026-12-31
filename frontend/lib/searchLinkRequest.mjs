/**
 * A link to a search (`/?q=intro`) is static HTML, so its results used to be
 * requested only once the page was interactive. `searchLinkRequestScript`
 * starts that request from the document's head instead, and `useSearch` takes
 * it with `takeSearchLinkRequest` when it would otherwise make the same one.
 */
const REQUEST = "__searchLinkRequest";

// Runs inside `searchLinkScript`, where `q` is the search of the link. The
// address and the body must stay what `getSearchUrl` and `useSearch` make.
export const searchLinkRequestScript = `var u="/api/search?q="+encodeURIComponent(q);window.${REQUEST}={url:u,body:fetch(u).then(function(r){return r.json()}).catch(function(){return null})}`;

/**
 * The response body of the request the head started, if it was for `url`.
 * The request is given out once: whatever is searched next is asked again.
 */
export const takeSearchLinkRequest = (url) => {
  const request = window[REQUEST];
  delete window[REQUEST];
  return request?.url === url ? request.body : undefined;
};
