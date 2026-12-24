const lastWord = (name) => name.trim().split(/\s+/).pop().toLowerCase();

/**
 * The extension embeds `/class/<code>?static=<filter>`, where the filter is
 * the last word of an instructor's name on Schedule Builder. Returns the
 * items whose instructor's last name is the filter ("Smith" is not
 * "Smith-Thornton"). When nobody has that last name, falls back to the names
 * containing the filter, so a name the two sites write differently still
 * finds its instructor.
 */
export const filterByInstructor = (items, getName, filter) => {
  const wanted = filter.trim().toLowerCase();
  const byLastName = items.filter((item) => lastWord(getName(item)) === wanted);
  if (byLastName.length > 0) return byLastName;
  return items.filter((item) => getName(item).toLowerCase().includes(wanted));
};
