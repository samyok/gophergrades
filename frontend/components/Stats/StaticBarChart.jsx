import { barGrades } from "../../lib/barGrades.mjs";
import { percentsOf } from "../../lib/percent.mjs";
import { LABEL_HEIGHT, labelStyle } from "./staticChartLabel";

export const StaticBarChart = ({ distribution, hasLetterGrades }) => {
  const BAR_GRAPH_HEIGHT = 144;
  // without an area chart beside them, the bars are the whole chart
  const BAR_WIDTH = hasLetterGrades ? 36 : 96;
  const BAR_GAP = hasLetterGrades ? 0 : 24;

  const { grades } = distribution;
  // create a bar graph of the grade distribution of NG, S, P, N, and W only in that order

  const { shownGrades, maxValue } = barGrades(grades);

  const percents = percentsOf(grades);

  const bars = shownGrades.map(([grade, count, color]) => ({
    grade,
    share: percents[grade],
    // keep a sliver for grades too rare to reach a pixel
    height: count > 0 ? Math.max(2, (count / maxValue) * BAR_GRAPH_HEIGHT) : 0,
    color,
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
