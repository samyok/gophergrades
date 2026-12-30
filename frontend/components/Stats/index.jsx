import { gpaSummary } from "../../lib/gpa.mjs";
import { pointsOf } from "../../lib/percent.mjs";
import { AreaChart } from "./AreaChart";
import { BarChart } from "./BarChart";
import { StaticAreaChart } from "./StaticAreaChart";
import { StaticBarChart } from "./StaticBarChart";

export default function Stats({
  distribution = {},
  isMobile = false,
  isStatic = false,
}) {
  const { grades } = distribution;

  const allGrades = Object.entries(grades ?? {});

  const { averageGPA, averageGradeLetter, hasLetterGrades } =
    gpaSummary(grades);

  // get the letter grade with the most students
  const mostStudents = allGrades.reduce(
    (acc, [grade, count]) => (count > acc[1] ? [grade, count] : acc),
    ["", 0]
  )[0];

  // what percentage of the students got the most common grade
  const mostStudentsPercent = pointsOf(grades ?? {})[mostStudents] ?? 0;

  // the same share before it is rounded: what distributions are ordered by, so
  // totalling the chart's percents to 100 moves no card
  const totalStudents = allGrades.reduce(
    (total, [, count]) => total + count,
    0
  );
  const mostStudentsShare =
    totalStudents > 0 ? (100 * grades[mostStudents]) / totalStudents : 0;

  const AreaChartComponent = isStatic ? StaticAreaChart : AreaChart;
  const BarChartComponent = isStatic ? StaticBarChart : BarChart;
  return {
    Component: (
      <AreaChartComponent
        isMobile={isMobile}
        distribution={distribution}
        averageGPA={averageGPA}
        hasLetterGrades={hasLetterGrades}
      />
    ),
    BarChart: (
      <BarChartComponent
        isMobile={isMobile}
        distribution={distribution}
        hasLetterGrades={hasLetterGrades}
      />
    ),
    averageGPA,
    averageGradeLetter,
    mostStudents,
    mostStudentsPercent,
    mostStudentsShare,
  };
}
