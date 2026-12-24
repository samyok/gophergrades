/**
 * Spaces are stripped from a search before it is matched, so a search with
 * nothing else in it would match every class, instructor and department.
 */
export const isBlankSearch = (text) => text.trim() === "";
