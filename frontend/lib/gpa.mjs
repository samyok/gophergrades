export const GPA_MAP = {
  "A+": 4.333,
  A: 4,
  "A-": 3.667,
  "B+": 3.333,
  B: 3,
  "B-": 2.667,
  "C+": 2.333,
  C: 2,
  "C-": 1.667,
  "D+": 1.333,
  D: 1,
  "D-": 0.667,
  F: 0,
};

/**
 * Adds up maps of grade to student count, grade by grade. Grades keep the
 * order in which they first appear.
 */
export const sumGrades = (gradeMaps) => {
  const total = {};
  gradeMaps.forEach((grades) => {
    Object.entries(grades).forEach(([grade, count]) => {
      total[grade] = (total[grade] || 0) + count;
    });
  });
  return total;
};

/**
 * Average GPA (to 3 decimals) and the letter closest to it, from a map of
 * grade to student count. Grades without a GPA value (S, N, P, W, ...) are
 * ignored; with no letter grades at all, `averageGPA` is "NaN".
 */
export const gpaSummary = (grades) => {
  const letterGrades = Object.entries(grades ?? {}).filter(([grade]) =>
    Object.keys(GPA_MAP).includes(grade)
  );

  const students = letterGrades.reduce((acc, [, count]) => acc + count, 0);

  const averageGPA = (
    letterGrades.reduce(
      (acc, [grade, count]) => acc + GPA_MAP[grade] * count,
      0
    ) / students
  ).toFixed(3);

  const [averageGradeLetter] = Object.entries(GPA_MAP).reduce(
    (closest, [letter, gpa]) =>
      Math.abs(gpa - averageGPA) < Math.abs(closest[1] - averageGPA)
        ? [letter, gpa]
        : closest
  );

  return { averageGPA, averageGradeLetter, hasLetterGrades: students > 0 };
};
