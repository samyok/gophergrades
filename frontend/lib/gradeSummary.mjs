// Whether a distribution has an average to show: only letter grades count
// toward one, so S/N courses have none. An average of 0 (all F) is one.
export const hasAverage = ({ hasLetterGrades }) => hasLetterGrades;

// The one-line grade summary of a distribution: its average, or its most
// common grade when it has no average (S/N courses).
export const gradeSummary = (dist) => {
  const withAverage = hasAverage(dist);
  const grade = withAverage ? dist.averageGradeLetter : dist.mostStudents;
  return {
    grade,
    label: withAverage
      ? `${grade} Average (${dist.averageGPA})`
      : `Most Common: ${grade} (${dist.mostStudentsShare})`,
  };
};
