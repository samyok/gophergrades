import { areaChartScale } from "../../lib/areaChartScale.mjs";
import { TRAFFIC_LIGHT_ID, trafficLightGradient } from "./TrafficLightGradient";
import { LABEL_HEIGHT, LABEL_WIDTH, labelStyle } from "./staticChartLabel";

export const StaticAreaChart = ({
  distribution,
  averageGPA,
  hasLetterGrades,
}) => {
  const scale = 3.2;
  const AREA_GRAPH_HEIGHT = 45 * scale;
  const AREA_GRAPH_WIDTH = 300 * scale;

  if (!hasLetterGrades) return null;

  const { grades } = distribution;
  const { letterGrades, gradeX, countY, gpaX } = areaChartScale({
    grades,
    width: AREA_GRAPH_WIDTH,
    height: AREA_GRAPH_HEIGHT,
  });

  const points = `0,${AREA_GRAPH_HEIGHT} ${letterGrades
    .map((grade) => `${gradeX(grade)},${countY(grades?.[grade] ?? 0)}`)
    .join(" ")} ${AREA_GRAPH_WIDTH},${AREA_GRAPH_HEIGHT}`;

  const averageX = gpaX(Number(averageGPA));

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <svg
        height={AREA_GRAPH_HEIGHT}
        width={AREA_GRAPH_WIDTH}
        viewBox={`0 0 ${AREA_GRAPH_WIDTH} ${AREA_GRAPH_HEIGHT}`}
      >
        <defs>{trafficLightGradient}</defs>
        {/* satori drops a quoted url() set through style, so fill is an attribute */}
        <polygon
          points={points}
          fill={`url(#${TRAFFIC_LIGHT_ID})`}
          fillOpacity={0.8}
        />
        <line
          x1={0}
          y1={AREA_GRAPH_HEIGHT - 1}
          x2={AREA_GRAPH_WIDTH}
          y2={AREA_GRAPH_HEIGHT - 1}
          stroke={"#1B202B"}
          strokeOpacity={0.15}
          strokeWidth={2}
        />
        <line
          x1={averageX}
          y1={0}
          x2={averageX}
          y2={AREA_GRAPH_HEIGHT}
          stroke={"#1B202B"}
          strokeOpacity={0.5}
          strokeWidth={2}
        />
      </svg>
      <div
        style={{ display: "flex", height: LABEL_HEIGHT, position: "relative" }}
      >
        {letterGrades.map(
          (grade) =>
            grade.length === 1 && (
              <span
                key={grade}
                style={{
                  ...labelStyle,
                  position: "absolute",
                  bottom: 0,
                  left: gradeX(grade) - LABEL_WIDTH / 2,
                }}
              >
                {grade}
              </span>
            )
        )}
      </div>
    </div>
  );
};
