import { GPA_MAP } from "../../lib/letterTo";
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

  const impactingGrades = Object.entries(grades ?? {}).filter(([grade]) =>
    Object.keys(GPA_MAP).includes(grade)
  );

  const allGrades = Object.entries(grades ?? {});

  const totalStudents = allGrades.reduce(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    (acc, [_, count]) => acc + count,
    0
  );

  const totalImpactingStudents = impactingGrades.reduce(
    (acc, [, count]) => acc + count,
    0
  );

  const averageGPA = (
    impactingGrades.reduce(
      (acc, [grade, count]) => acc + GPA_MAP[grade] * count,
      0
    ) / totalImpactingStudents
  ).toFixed(3);

  // find closest letter grade to averageGPA
  const averageGradeLetter = Object.entries(GPA_MAP).reduce(
    (acc, [letter, gpa]) => {
      if (Math.abs(gpa - averageGPA) < Math.abs(acc[1] - averageGPA)) {
        return [letter, gpa];
      }
      return acc;
    }
  )[0];

  // get the letter grade with the most students
  const mostStudents = allGrades.reduce(
    (acc, [grade, count]) => (count > acc[1] ? [grade, count] : acc),
    ["", 0]
  )[0];

  // what percentage of the students got the most common grade
  const mostStudentsPercent = (
    (100 * (grades?.[mostStudents] ?? 0)) /
    totalStudents
  ).toFixed(0);

  const AreaChartComponent = isStatic ? StaticAreaChart : AreaChart;
  const BarChartComponent = isStatic ? StaticBarChart : BarChart;
  return {
    Component: (
      <AreaChartComponent
        isMobile={isMobile}
        distribution={distribution}
        averageGPA={averageGPA}
        hasLetterGrades={totalImpactingStudents > 0}
      />
    ),
    BarChart: (
      <BarChartComponent
        isMobile={isMobile}
        distribution={distribution}
        hasLetterGrades={totalImpactingStudents > 0}
      />
    ),
    averageGPA,
    averageGradeLetter,
    mostStudents,
    mostStudentsPercent,
  };
}
