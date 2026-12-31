import { count } from "./count.mjs";

export const CARDS = [
  {
    key: "RECC",
    source: "Recommend",
    statement: "I would recommend this class to a friend.",
  },
  {
    key: "EFFORT",
    source: "Effort",
    statement: "Effort needed to succeed is reasonable.",
  },
  {
    key: "DEEP_UND",
    source: "Understanding",
    statement: "Deeper understanding of the subject matter.",
  },
  {
    key: "STIM_INT",
    source: "Interesting",
    statement: "Interest in the subject matter was stimulated.",
  },
  {
    key: "ACC_SUP",
    source: "Activities",
    statement: "Activities supported learning.",
  },
];

// Ratings run from 1 to 6, so a 0 is a rating that was never collected.
export const srtCards = (ratings) =>
  CARDS.filter(({ key }) => ratings[key] > 0).map(
    ({ key, source, statement }) => ({
      source,
      tooltip: `${statement} (${count(ratings.RESP, "response")})`,
      val: ratings[key].toFixed(2),
    })
  );
