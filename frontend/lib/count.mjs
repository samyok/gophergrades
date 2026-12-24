// "1 student", "129,154 students": a count with its noun, as shown to people.
export const count = (n, singular, plural = `${singular}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? singular : plural}`;
