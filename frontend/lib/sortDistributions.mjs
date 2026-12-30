// Pass/fail-only distributions have no GPA ("NaN") and are listed first.
const gpaRank = ({ averageGPA }) => {
  const gpa = Number(averageGPA);
  return Number.isNaN(gpa) ? Infinity : gpa;
};

// Highest average GPA first; ties go to the larger most-common-grade share.
export const byAverageGPA = (a, b) => {
  const aGPA = gpaRank(a);
  const bGPA = gpaRank(b);
  if (aGPA !== bGPA) return bGPA - aGPA;
  return Number(b.mostStudentsPercent) - Number(a.mostStudentsPercent);
};
