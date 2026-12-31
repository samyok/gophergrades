import { GPA_MAP } from "./gpa.mjs";

const GRADES_BY_GPA = Object.keys(GPA_MAP).sort(
  (a, b) => GPA_MAP[a] - GPA_MAP[b]
);

// Grades the data rarely or never holds: an empty point for one would pull
// every curve down to zero there.
const RARE_GRADES = ["A+", "D-"];

/**
 * Shared geometry of the grade area chart: one evenly spaced point per letter
 * grade from F up to A (plus A+ and D- when anyone got one), with the most
 * common letter grade at the top. Grades without a GPA value (S, N, W, ...)
 * are drawn in the bar chart, so they take no part in either axis.
 */
export const areaChartScale = ({ grades, width, height }) => {
  const letterGrades = GRADES_BY_GPA.filter(
    (grade) => !RARE_GRADES.includes(grade) || grades?.[grade] > 0
  );
  const lastIndex = letterGrades.length - 1;
  const maxCount = Math.max(
    ...letterGrades.map((grade) => grades?.[grade] ?? 0)
  );

  const indexX = (index) => (width * index) / lastIndex;

  return {
    letterGrades,
    gradeX: (grade) => indexX(letterGrades.indexOf(grade)),
    countY: (count) => height * (1 - count / maxCount),
    /** Where a GPA falls between the points of its two neighbouring grades. */
    gpaX: (gpa) => {
      const upper = Math.max(
        1,
        letterGrades.findIndex((grade) => GPA_MAP[grade] >= gpa)
      );
      const lowerGpa = GPA_MAP[letterGrades[upper - 1]];
      const upperGpa = GPA_MAP[letterGrades[upper]];
      return indexX(upper - 1 + (gpa - lowerGpa) / (upperGpa - lowerGpa));
    },
    /** The grade whose point is closest to a horizontal position. */
    gradeAtX: (x) => letterGrades[Math.round((x / width) * lastIndex)],
  };
};
