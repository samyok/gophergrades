// Whether a distribution has an average to show: S/N courses have none, and
// an average of 0 is not shown.
export const hasAverage = ({ averageGPA }) => averageGPA > 0;

// The one-line grade summary of a distribution: its average, or its most
// common grade when it has no average (S/N courses).
export const gradeSummary = (dist) => {
  const withAverage = hasAverage(dist);
  const grade = withAverage ? dist.averageGradeLetter : dist.mostStudents;
  return {
    grade,
    label: withAverage
      ? `${grade} Average (${dist.averageGPA})`
      : `Most Common: ${grade} (${dist.mostStudentsPercent}%)`,
  };
};
