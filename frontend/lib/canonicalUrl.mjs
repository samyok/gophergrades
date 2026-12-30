const SITE_URL = "https://umn.lol";

export const canonicalUrl = (path) => `${SITE_URL}${path.split(/[?#]/)[0]}`;

// A missing address has no canonical URL: pages/404.jsx renders for every one.
export const pageUrl = ({ pathname, asPath }) =>
  pathname === "/404" ? null : canonicalUrl(asPath);

// Production serves share images from the site's own address; a preview
// deployment serves them itself, so its previews show its own images.
const IMAGE_ORIGIN =
  process.env.NEXT_PUBLIC_VERCEL_ENV !== "production" &&
  process.env.NEXT_PUBLIC_VERCEL_URL
    ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`
    : SITE_URL;

export const shareImageUrl = (path) => `${IMAGE_ORIGIN}${path}`;
