// "129,154": a number as shown to people.
export const formatNumber = (n) => n.toLocaleString("en-US");

// "1 student", "129,154 students": a count with its noun.
export const count = (n, singular, plural = `${singular}s`) =>
  `${formatNumber(n)} ${n === 1 ? singular : plural}`;
