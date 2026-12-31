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

// Highest average GPA first, for a list that already has an order: classes
// with the same GPA keep it, and pass/fail-only classes, which have no GPA to
// compare, follow the graded ones.
export const byHighestGPA = (a, b) => {
  const aGPA = Number(a.averageGPA);
  const bGPA = Number(b.averageGPA);
  if (Number.isNaN(aGPA) || Number.isNaN(bGPA)) {
    return Number.isNaN(aGPA) - Number.isNaN(bGPA);
  }
  return bGPA - aGPA;
};
