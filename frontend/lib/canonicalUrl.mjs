const SITE_URL = "https://umn.lol";

export const canonicalUrl = (path) => `${SITE_URL}${path.split(/[?#]/)[0]}`;
