import { formatNumber } from "./count.mjs";
import { percentsOf } from "./percent.mjs";

/**
 * What a grade chart says to a screen reader, which cannot hover it:
 * "Students by letter grade: A 50 (25%), A- 20 (10%)". Percentages are of
 * every student in `grades`, as in the chart's hover text. Grades nobody got
 * are left out to keep the label short.
 */
export const chartLabel = ({ title, grades, shown }) => {
  const percents = percentsOf(grades);
  const counts = shown
    .filter((grade) => grades[grade] > 0)
    .map(
      (grade) => `${grade} ${formatNumber(grades[grade])} (${percents[grade]})`
    );
  return `${title}: ${counts.join(", ") || "none"}`;
};
