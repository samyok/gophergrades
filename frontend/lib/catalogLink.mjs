// The University retired this catalog; its links now land on a generic notice.
const RETIRED_CATALOG_HOST = "onestop2.umn.edu";

const isRetiredCatalogLink = (link) => {
  try {
    return new URL(link).hostname === RETIRED_CATALOG_HOST;
  } catch {
    return false;
  }
};

/**
 * Returns the catalog link to show for a class: its `onestop` value, or null
 * when the class has none or it points at the retired catalog.
 */
export const catalogLink = (onestop) =>
  !onestop || isRetiredCatalogLink(onestop) ? null : onestop;
