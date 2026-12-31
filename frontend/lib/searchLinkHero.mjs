/**
 * The home page is static HTML with its hero open, so a link to a search
 * (`/?q=intro`) would paint the hero and only collapse it once the page is
 * interactive. `searchLinkScript` marks such a load before the first paint,
 * `searchLinkStyles` keeps the hero out of a marked page, and the home page
 * calls `showHero` once it has collapsed the hero itself.
 */
import { isBlankSearch } from "./blankSearch.mjs";
import { searchLinkRequestScript } from "./searchLinkRequest.mjs";

const SEARCH_LINK_ATTRIBUTE = "data-search-link";

export const HERO_IMAGE = "/images/Goldy.webp";

// Goldy at the widths screens draw it at: a phone's slot is under 325px, so
// 650 and 975 cover it at 2x and 3x, and 650 is the whole slot at 1x.
export const HERO_SRCSET = `/images/Goldy-650.webp 650w, /images/Goldy-975.webp 975w, ${HERO_IMAGE} 1300w`;

// The width of the hero's box on the home page: 650px, and at most 75vw
// below Chakra's `sm` breakpoint and 50vw from it up.
export const HERO_SIZES =
  "(min-width: 30em) min(650px, 50vw), min(650px, 75vw)";

// Mirrors useSearch: the first `q` of the home page, unless it is blank.
// The hero image is lazy so that a search link never downloads it; the plain
// home page preloads it here, as early as the browser found it in the HTML,
// with the same candidates as the image so that both pick the same file.
// A search link asks for its results here too: see searchLinkRequest.
// A browser whose preload cannot take candidates (Safari before 17.2) would
// preload nothing, so it asks through an image instead, as `preloadHero` does.
export const searchLinkScript = `if(location.pathname==="/"){var q=new URLSearchParams(location.search).get("q")||"";if(q.trim()){document.documentElement.setAttribute("${SEARCH_LINK_ATTRIBUTE}","");${searchLinkRequestScript}}else{var l=document.createElement("link");l.rel="preload";l.as="image";l.fetchPriority="high";if("imageSrcset" in l){l.imageSrcset="${HERO_SRCSET}";l.imageSizes="${HERO_SIZES}";document.head.appendChild(l)}else{var i=new Image;i.sizes="${HERO_SIZES}";i.srcset="${HERO_SRCSET}";i.src="${HERO_IMAGE}"}}}`;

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

export const isHeroHidden = () =>
  document.documentElement.hasAttribute(SEARCH_LINK_ATTRIBUTE);

export const showHero = () =>
  document.documentElement.removeAttribute(SEARCH_LINK_ATTRIBUTE);

/**
 * Arriving from another page skips `searchLinkScript`, so the home page asks
 * for the hero image as it mounts, as early as an image that is not lazy,
 * unless it arrives on a search, which hides the hero.
 */
export const preloadHero = () => {
  const search = new URLSearchParams(window.location.search).get("q") ?? "";
  if (!isBlankSearch(search)) return;
  const image = new Image();
  image.sizes = HERO_SIZES;
  image.srcset = HERO_SRCSET;
  image.src = HERO_IMAGE;
};
