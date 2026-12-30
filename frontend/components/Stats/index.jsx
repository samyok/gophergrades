import { gpaSummary } from "../../lib/gpa.mjs";
import { percentOf } from "../../lib/percent.mjs";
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

  const totalStudents = allGrades.reduce(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    (acc, [_, count]) => acc + count,
    0
  );

  const { averageGPA, averageGradeLetter, hasLetterGrades } =
    gpaSummary(grades);

  // get the letter grade with the most students
  const mostStudents = allGrades.reduce(
    (acc, [grade, count]) => (count > acc[1] ? [grade, count] : acc),
    ["", 0]
  )[0];

  const mostStudentsCount = grades?.[mostStudents] ?? 0;

  // what percentage of the students got the most common grade, for ordering
  const mostStudentsPercent = (
    (100 * mostStudentsCount) /
    totalStudents
  ).toFixed(0);

  // the same share as shown: "97%", or ">99%" when a few students got another
  const mostStudentsShare = percentOf(mostStudentsCount, totalStudents);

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
