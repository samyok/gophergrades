const lastWord = (name) => name.trim().split(/\s+/).pop().toLowerCase();

/** The items whose instructor's last name is the filter. */
export const filterByLastName = (items, getName, filter) => {
  const wanted = filter.trim().toLowerCase();
  return items.filter((item) => lastWord(getName(item)) === wanted);
};

/**
 * The extension embeds `/class/<code>?static=<filter>`, where the filter is
 * the last word of an instructor's name on Schedule Builder. Returns the
 * items whose instructor's last name is the filter ("Smith" is not
 * "Smith-Thornton"). When nobody has that last name, returns the instructors
 * with a hyphenated last name that has the filter as one of its parts
 * ("Thornton" finds "Smith-Thornton").
 */
export const filterByInstructor = (items, getName, filter) => {
  const byLastName = filterByLastName(items, getName, filter);
  if (byLastName.length > 0) return byLastName;
  const wanted = filter.trim().toLowerCase();
  return items.filter((item) =>
    lastWord(getName(item)).split("-").includes(wanted)
  );
};
