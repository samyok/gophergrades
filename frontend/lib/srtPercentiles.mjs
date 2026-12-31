import { CARDS } from "./srtCards.mjs";

// A rating averaged from fewer responses than this is neither ranked nor
// counted among the classes others are ranked against.
const MIN_RESPONSES = 5;

// RESPONSES, where a class has it, counts the responses behind each rating;
// RESP counts the class's responses to the whole survey.
const isRanked = (ratings, key) =>
  ratings[key] > 0 &&
  (ratings.RESPONSES?.[key] ?? ratings.RESP) >= MIN_RESPONSES;

/** Each rating's scores across `classes`, ascending. */
export const rankScores = (classes, keys) =>
  Object.fromEntries(
    keys.map((key) => [
      key,
      Float64Array.from(
        classes.filter((ratings) => isRanked(ratings, key)),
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
 * For each rating of a class that is ranked, the whole percentage of the
 * other ranked classes that score lower. `ranked` comes from `rankScores`
 * and includes the class itself.
 */
export const srtPercentiles = (ratings, ranked) =>
  Object.fromEntries(
    Object.entries(ranked)
      .filter(([key, scores]) => isRanked(ratings, key) && scores.length > 1)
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

const percentileNote = (percentile) => {
  if (percentile === 100) return "Above every other class";
  if (percentile < LOWEST_PERCENTILE_ABOVE)
    return `Bottom ${percentile + 1}% of classes`;
  return `Above ${percentile}% of classes`;
};

/** The line each card shows for its percentile, by the card's `source`. */
export const percentileNotes = (percentiles) =>
  Object.fromEntries(
    CARDS.filter(({ key }) => key in percentiles).map(({ key, source }) => [
      source,
      percentileNote(percentiles[key]),
    ])
  );
