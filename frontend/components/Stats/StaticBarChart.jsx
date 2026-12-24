import { LABEL_HEIGHT, labelStyle } from "./staticChartLabel";

// a grade some students received never reads as 0%
const shareLabel = (count, total) => {
  const percent = Math.round((100 * count) / total);
  return count > 0 && percent === 0 ? "<1%" : `${percent}%`;
};

export const StaticBarChart = ({ distribution, hasLetterGrades }) => {
  const BAR_GRAPH_HEIGHT = 144;
  // without an area chart beside them, the bars are the whole chart
  const BAR_WIDTH = hasLetterGrades ? 32 : 96;
  const BAR_GAP = hasLetterGrades ? 0 : 24;

  const { grades } = distribution;
  // create a bar graph of the grade distribution of S, P, N, and W only in that order

  const barGrades = ["S", "P", "N", "W"];

  // filter out grades that aren't in the bar graph, and sort them to be in that order
  // also, if there are no P grades, don't show that bar
  const filteredGrades = Object.entries(grades)
    .filter(([grade]) => barGrades.includes(grade))
    .sort(
      ([gradeA], [gradeB]) =>
        barGrades.indexOf(gradeA) - barGrades.indexOf(gradeB)
    )
    .filter(([grade]) => grade !== "P" || grades.P > 0);

  // get the max value of ALL the grades so the graphs have the same scale
  const maxValue = Math.max(...Object.values(grades));

  const totalStudents = Object.values(grades).reduce(
    (total, gradeCount) => total + gradeCount,
    0
  );

  // the color should be red if the grade is "W" and the number of Ws is greater than 7.5% of the total number of grades
  const bars = filteredGrades.map(([grade, count]) => ({
    grade,
    share: shareLabel(count, totalStudents),
    // keep a sliver for grades too rare to reach a pixel
    height: count > 0 ? Math.max(2, (count / maxValue) * BAR_GRAPH_HEIGHT) : 0,
    color:
      grade === "W" && count > 0.075 * totalStudents ? "#ff0d14" : "#1B202B",
  }));

  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: BAR_GAP }}>
      {bars.map(({ grade, share, height, color }) => (
        <div
          key={grade}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            width: BAR_WIDTH,
          }}
        >
          {!hasLetterGrades && (
            <span style={{ ...labelStyle, width: BAR_WIDTH, marginBottom: 6 }}>
              {share}
            </span>
          )}
          <div
            style={{
              width: BAR_WIDTH,
              height,
              backgroundColor: color,
              opacity: 0.3,
            }}
          />
          <span
            style={{
              ...labelStyle,
              width: BAR_WIDTH,
              height: LABEL_HEIGHT,
              alignItems: "flex-end",
            }}
          >
            {grade}
          </span>
        </div>
      ))}
    </div>
  );
};
