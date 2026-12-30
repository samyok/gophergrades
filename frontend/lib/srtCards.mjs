import { count } from "./count.mjs";

const CARDS = [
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

// An average of fewer responses than this says more about who answered than
// about the class.
const MIN_RESPONSES = 5;

// Ratings run from 1 to 6, so a 0 is a rating that was never collected.
export const srtCards = (ratings) =>
  CARDS.filter(
    ({ key }) => ratings.RESP >= MIN_RESPONSES && ratings[key] > 0
  ).map(({ key, source, statement }) => ({
    source,
    tooltip: `${statement} (${count(ratings.RESP, "response")})`,
    val: ratings[key].toFixed(2),
  }));
