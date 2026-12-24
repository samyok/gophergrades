import { GRADE_ORDER } from "../../lib/letterTo";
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
  const hasAPlus = grades?.["A+"] > 0;

  const maxGrade = Math.max(...Object.values(grades ?? {}));

  const letterGrades = GRADE_ORDER.filter(
    (grade) => hasAPlus || grade !== "A+"
  );
  const gradeX = (index) =>
    (AREA_GRAPH_WIDTH * index) / (letterGrades.length - 1);

  const points = `0,${AREA_GRAPH_HEIGHT} ${letterGrades
    .map(
      (grade, index) =>
        `${gradeX(index)},${
          AREA_GRAPH_HEIGHT * (1 - (grades?.[grade] ?? 0) / maxGrade)
        }`
    )
    .join(" ")} ${AREA_GRAPH_WIDTH},${AREA_GRAPH_HEIGHT}`;

  const maxGPA = hasAPlus ? 4.333 : 4;

  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <svg
        height={AREA_GRAPH_HEIGHT}
        width={AREA_GRAPH_WIDTH}
        viewBox={`0 0 ${AREA_GRAPH_WIDTH} ${AREA_GRAPH_HEIGHT}`}
      >
        <defs>
          <linearGradient
            id={"trafficLight"}
            x1={"0"}
            y1={"0.5"}
            x2={"1"}
            y2={"0.5"}
          >
            <stop offset={"0%"} stopColor={"#ff0000"} />
            <stop offset={"40.5%"} stopColor={"#ec6c17"} />
            <stop offset={"50%"} stopColor={"#e89029"} />
            <stop offset={"65%"} stopColor={"#ecc94b"} />
            <stop offset={"80%"} stopColor={"#ecc94b"} />
            <stop offset={"85%"} stopColor={"#c0c246"} />
            <stop offset={"90%"} stopColor={"#93ba41"} />
            <stop offset={"95%"} stopColor={"#38a169"} />
            <stop offset={"100%"} stopColor={"#38a169"} />
          </linearGradient>
        </defs>
        {/* satori drops a quoted url() set through style, so fill is an attribute */}
        <polygon
          points={points}
          fill={"url(#trafficLight)"}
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
          x1={(AREA_GRAPH_WIDTH * averageGPA) / maxGPA}
          y1={0}
          x2={(AREA_GRAPH_WIDTH * averageGPA) / maxGPA}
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
          (grade, index) =>
            grade.length === 1 && (
              <span
                key={grade}
                style={{
                  ...labelStyle,
                  position: "absolute",
                  bottom: 0,
                  left: gradeX(index) - LABEL_WIDTH / 2,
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
