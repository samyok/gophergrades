// The one-line grade summary of a distribution: its average, or its most
// common grade when it has no average (S/N courses).
export const gradeSummary = (dist) => {
  const hasAverage = dist.averageGPA > 0;
  const grade = hasAverage ? dist.averageGradeLetter : dist.mostStudents;
  return {
    grade,
    label: hasAverage
      ? `${grade} Average (${dist.averageGPA})`
      : `Most Common: ${grade} (${dist.mostStudentsPercent}%)`,
  };
};
