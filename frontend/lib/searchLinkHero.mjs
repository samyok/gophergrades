/**
 * The home page is static HTML with its hero open, so a link to a search
 * (`/?q=intro`) would paint the hero and only collapse it once the page is
 * interactive. `searchLinkScript` marks such a load before the first paint,
 * `searchLinkStyles` keeps the hero out of a marked page, and the home page
 * calls `showHero` once it has collapsed the hero itself.
 */
import { isBlankSearch } from "./blankSearch.mjs";

const SEARCH_LINK_ATTRIBUTE = "data-search-link";

export const HERO_IMAGE = "/images/Goldy.webp";

// Mirrors useSearch: the first `q` of the home page, unless it is blank.
// The hero image is lazy so that a search link never downloads it; the plain
// home page preloads it here, as early as the browser found it in the HTML.
export const searchLinkScript = `if(location.pathname==="/"){if((new URLSearchParams(location.search).get("q")||"").trim())document.documentElement.setAttribute("${SEARCH_LINK_ATTRIBUTE}","");else{var l=document.createElement("link");l.rel="preload";l.as="image";l.fetchPriority="high";l.href="${HERO_IMAGE}";document.head.appendChild(l)}}`;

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

/**
 * Arriving from another page skips `searchLinkScript`, so the home page asks
 * for the hero image as it mounts, as early as an image that is not lazy,
 * unless it arrives on a search, which hides the hero.
 */
export const preloadHero = () => {
  const search = new URLSearchParams(window.location.search).get("q") ?? "";
  if (isBlankSearch(search)) new Image().src = HERO_IMAGE;
};
