// the grades the bar chart beside the grade curve draws, in the order drawn
const BAR_GRADES = ["NG", "S", "P", "N", "W"];

const BAR_COLOR = "#1B202B";
const HIGH_WITHDRAWAL_COLOR = "#ff0d14";
// the W bar turns red once more than this share of the students withdrew
const HIGH_WITHDRAWAL_SHARE = 0.075;

/**
 * What both bar charts (the hoverable one and the preview image's) draw from
 * a class's grade counts:
 * - `shownGrades`: [grade, count, color] for each bar, in BAR_GRADES order.
 *   P and NG get a bar only when someone got that grade. The W bar is red
 *   when more than 7.5% of every student in `grades` withdrew.
 * - `maxValue`: the largest count of ALL the grades, so the bars share the
 *   grade curve's scale.
 */
export const barGrades = (grades) => {
  const counts = Object.values(grades);
  const maxValue = Math.max(...counts);
  const totalStudents = counts.reduce(
    (total, gradeCount) => total + gradeCount,
    0
  );

  const colorOf = (grade) =>
    grade === "W" && grades.W > HIGH_WITHDRAWAL_SHARE * totalStudents
      ? HIGH_WITHDRAWAL_COLOR
      : BAR_COLOR;

  const shownGrades = BAR_GRADES.filter((grade) => Object.hasOwn(grades, grade))
    .filter((grade) => grade !== "P" || grades.P > 0)
    .filter((grade) => grade !== "NG" || grades.NG > 0)
    .map((grade) => [grade, grades[grade], colorOf(grade)]);

  return { shownGrades, maxValue };
};
