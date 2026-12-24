/**
 * The contributors the footer lists, from /api/contributors. Resolves to an
 * empty list when the route fails or cannot be reached, so the footer shows
 * no avatars instead of rejecting.
 */
export const getContributors = async () => {
  try {
    const res = await fetch("/api/contributors");
    if (!res.ok) return [];
    const { data } = await res.json();
    return data;
  } catch {
    return [];
  }
};
