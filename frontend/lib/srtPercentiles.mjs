import { CARDS, hasEnoughResponses } from "./srtCards.mjs";

/**
 * Each rating's scores across `classes`, ascending. A rating with too few
 * responses for a card is neither ranked nor ranked against.
 */
export const rankScores = (classes, keys) =>
  Object.fromEntries(
    keys.map((key) => [
      key,
      Float64Array.from(
        classes.filter((ratings) => hasEnoughResponses(ratings, key)),
        (ratings) => ratings[key]
      ).sort(),
    ])
  );

const countBelow = (sorted, score) => {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (sorted[middle] < score) low = middle + 1;
    else high = middle;
  }
  return low;
};

/**
 * For each rating of a class that has a card, the whole percentage of the
 * other ranked classes that score lower. `ranked` comes from `rankScores`
 * and includes the class itself.
 */
export const srtPercentiles = (ratings, ranked) =>
  Object.fromEntries(
    Object.entries(ranked)
      .filter(
        ([key, scores]) => hasEnoughResponses(ratings, key) && scores.length > 1
      )
      .map(([key, scores]) => [
        key,
        Math.floor(
          (100 * countBelow(scores, ratings[key])) / (scores.length - 1)
        ),
      ])
  );

// Percentiles are rounded down, so one this low reads as being above almost
// no class; it is worded by the share of classes it falls within instead.
const LOWEST_PERCENTILE_ABOVE = 2;

const percentileNote = (percentile) =>
  percentile < LOWEST_PERCENTILE_ABOVE
    ? `Bottom ${percentile + 1}% of classes`
    : `Above ${percentile}% of classes`;

/** The line each card shows for its percentile, by the card's `source`. */
export const percentileNotes = (percentiles) =>
  Object.fromEntries(
    CARDS.filter(({ key }) => key in percentiles).map(({ key, source }) => [
      source,
      percentileNote(percentiles[key]),
    ])
  );
