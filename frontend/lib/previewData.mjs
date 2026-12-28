/**
 * Builds the same-origin JSON API URL a preview image reads, e.g.
 * /api/class/CSCI1133, with the id encoded so it stays one path segment.
 */
export const previewDataUrl = (kind, id, base) =>
  new URL(`/api/${kind}/${encodeURIComponent(id)}`, base);

/**
 * Fetches the JSON API record a link preview image is drawn from.
 * Resolves to null when the record does not exist (the API answers 404),
 * so the caller can answer 404 instead of rendering. Any other failure
 * throws, so it is not mistaken for a missing record.
 */
export const fetchPreviewData = async (url, fetcher = fetch) => {
  const res = await fetcher(url);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Preview data request failed with ${res.status}: ${url}`);
  }

  const { data } = await res.json();
  return data;
};
