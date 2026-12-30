// the grades the bar chart beside the grade curve draws, in the order drawn
const BAR_GRADES = ["NG", "S", "P", "N", "W"];

/**
 * What both bar charts (the hoverable one and the preview image's) draw from
 * a class's grade counts:
 * - `shownGrades`: [grade, count] for each bar, in BAR_GRADES order. P and NG
 *   get a bar only when someone got that grade.
 * - `maxValue`: the largest count of ALL the grades, so the bars share the
 *   grade curve's scale.
 * - `totalStudents`: every student in `grades`.
 */
export const barGrades = (grades) => {
  const shownGrades = BAR_GRADES.filter((grade) => Object.hasOwn(grades, grade))
    .filter((grade) => grade !== "P" || grades.P > 0)
    .filter((grade) => grade !== "NG" || grades.NG > 0)
    .map((grade) => [grade, grades[grade]]);

  const counts = Object.values(grades);
  const maxValue = Math.max(...counts);
  const totalStudents = counts.reduce(
    (total, gradeCount) => total + gradeCount,
    0
  );

  return { shownGrades, maxValue, totalStudents };
};
