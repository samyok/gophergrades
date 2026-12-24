/**
 * Fetches the JSON API record a link preview image is drawn from.
 * Resolves to null when the lookup failed (e.g. an unknown id), so the
 * caller can answer 404 instead of rendering.
 */
export const fetchPreviewData = async (url, fetcher = fetch) => {
  const res = await fetcher(url);
  if (!res.ok) return null;

  const { success, data } = await res.json();
  return success && data ? data : null;
};
