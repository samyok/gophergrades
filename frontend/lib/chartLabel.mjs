import { formatNumber } from "./count.mjs";

/**
 * What a grade chart says to a screen reader, which cannot hover it:
 * "Students by letter grade: A 50 (25%), A- 20 (10%)". Percentages are of
 * every student in `grades`, as in the chart's hover text. Grades nobody got
 * are left out to keep the label short.
 */
export const chartLabel = ({ title, grades, shown }) => {
  const totalStudents = Object.values(grades).reduce(
    (total, gradeCount) => total + gradeCount,
    0
  );
  const counts = shown
    .filter((grade) => grades[grade] > 0)
    .map((grade) => {
      const gradeCount = grades[grade];
      const percent = Math.round((gradeCount * 100) / totalStudents);
      return `${grade} ${formatNumber(gradeCount)} (${percent}%)`;
    });
  return `${title}: ${counts.join(", ") || "none"}`;
};
