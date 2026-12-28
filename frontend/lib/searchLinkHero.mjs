/**
 * The home page is static HTML with its hero open, so a link to a search
 * (`/?q=intro`) would paint the hero and only collapse it once the page is
 * interactive. `searchLinkScript` marks such a load before the first paint,
 * `searchLinkStyles` keeps the hero out of a marked page, and the home page
 * calls `showHero` once it has collapsed the hero itself.
 */
const SEARCH_LINK_ATTRIBUTE = "data-search-link";

// Mirrors useSearch: the first `q` of the home page, unless it is blank.
export const searchLinkScript = `if(location.pathname==="/"&&(new URLSearchParams(location.search).get("q")||"").trim())document.documentElement.setAttribute("${SEARCH_LINK_ATTRIBUTE}","")`;

export const HERO_CLASS = "home-hero";

/**
 * Global styles: no hero, and a page tall enough that the footer starts
 * below the screen instead of being pushed there as the results open.
 */
export const searchLinkStyles = {
  [`html[${SEARCH_LINK_ATTRIBUTE}]`]: {
    [`.${HERO_CLASS}`]: { display: "none" },
    main: { minHeight: "100vh" },
  },
};

export const showHero = () =>
  document.documentElement.removeAttribute(SEARCH_LINK_ATTRIBUTE);
