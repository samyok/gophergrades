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

// Mirrors what React renders for `value && <Card />`: nothing for a missing
// rating, but the number itself for a rating of 0.
export const srtCards = (ratings) =>
  CARDS.map(
    ({ key, source, statement }) =>
      ratings[key] && {
        source,
        tooltip: `${statement} (${ratings.RESP} responses)`,
        val: ratings[key].toFixed(2),
      }
  ).filter((card) => card !== null && card !== undefined);
