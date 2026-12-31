/**
 * The contributors the footer lists, from the static file the build writes
 * (scripts/writeContributors.mjs). Resolves to an empty list when the file is
 * missing (no build has run, as under `yarn dev`) or cannot be reached, so
 * the footer shows no avatars instead of rejecting.
 */
export const getContributors = async () => {
  try {
    const res = await fetch("/contributors.json");
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
};
