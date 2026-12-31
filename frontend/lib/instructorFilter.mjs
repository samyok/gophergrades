const nameWords = (name) => name.trim().toLowerCase().split(/\s+/);
const lastWord = (name) => nameWords(name).at(-1);

// Of instructors sharing a last name, the ones with the filter's first name.
// All of them when the filter is a last name alone, or when nobody has that
// first name: Schedule Builder may know an instructor by another one.
const preferFirstName = (items, getName, filter) => {
  const [firstName, ...rest] = nameWords(filter);
  if (rest.length === 0) return items;
  const sameFirstName = items.filter((item) => {
    const words = nameWords(getName(item));
    return words.length > 1 && words[0] === firstName;
  });
  return sameFirstName.length > 0 ? sameFirstName : items;
};

/**
 * The items whose instructor's last name is the filter's last word. A filter
 * that is a full name ("Angela Wang") leaves out the others with that last
 * name when one of them has its first name.
 */
export const filterByLastName = (items, getName, filter) => {
  const wanted = lastWord(filter);
  return preferFirstName(
    items.filter((item) => lastWord(getName(item)) === wanted),
    getName,
    filter
  );
};

/**
 * The extension embeds `/class/<code>?static=<filter>`, where the filter is
 * an instructor's name on Schedule Builder, or its last word. Returns the
 * items whose instructor's last name is the filter's ("Smith" is not
 * "Smith-Thornton"). When nobody has that last name, returns the instructors
 * with a hyphenated last name that has the filter's as one of its parts
 * ("Thornton" finds "Smith-Thornton").
 */
export const filterByInstructor = (items, getName, filter) => {
  const byLastName = filterByLastName(items, getName, filter);
  if (byLastName.length > 0) return byLastName;
  const wanted = lastWord(filter);
  return preferFirstName(
    items.filter((item) => lastWord(getName(item)).split("-").includes(wanted)),
    getName,
    filter
  );
};
