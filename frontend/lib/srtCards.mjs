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

// An average of fewer responses than this says more about who answered than
// about the class.
const MIN_RESPONSES = 5;

// RESPONSES counts the responses behind each rating, which is fewer than the
// class total when a term left that rating out.
export const hasEnoughResponses = (ratings, key) =>
  ratings.RESPONSES?.[key] >= MIN_RESPONSES;

export const srtCards = (ratings) =>
  CARDS.filter(({ key }) => hasEnoughResponses(ratings, key)).map(
    ({ key, source, statement }) => ({
      source,
      tooltip: `${statement} (${count(ratings.RESPONSES[key], "response")})`,
      val: ratings[key].toFixed(2),
    })
  );
