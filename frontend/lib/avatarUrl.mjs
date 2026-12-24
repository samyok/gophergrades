const PIXEL_DENSITY = 2;

// GitHub serves the full-size upload unless the avatar URL carries a size (`s`).
export const avatarUrl = (url, displayPx) => {
  if (!url) return url;
  const sized = new URL(url);
  sized.searchParams.set("s", displayPx * PIXEL_DENSITY);
  return sized.toString();
};
