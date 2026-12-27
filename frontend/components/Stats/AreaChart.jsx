import { useState } from "react";
import { areaChartScale } from "../../lib/areaChartScale.mjs";
import { chartLabel } from "../../lib/chartLabel.mjs";
import { letterToGpa } from "../../lib/letterTo";
import { gradeHoverText } from "../../lib/gradeHoverText.mjs";
import { SHRINK_TO_FIT } from "./shrinkToFit";
import { TRAFFIC_LIGHT_ID } from "./TrafficLightGradient";

// The site's secondary text grey (Chakra gray.600): at least 4.5:1 on a card
// over any part of the page background, and quieter than the S N W labels.
const AXIS_LABEL_COLOR = "#4A5568";

// Coordinates are printed for every chart on the page, so drop the float
// noise: seven decimals is the shortest form that still draws the same pixels.
const round = (value) => Math.round(value * 1e7) / 1e7;

export const AreaChart = ({ distribution, averageGPA, isMobile = true }) => {
  const { isSummary } = distribution;
  let scale = isSummary ? 1.3 : 1;
  if (isMobile) scale = 0.8;

  const BOTTOM_MARGIN = 10;
  const AREA_GRAPH_HEIGHT = 50 * scale - BOTTOM_MARGIN;
  const AREA_GRAPH_WIDTH = 300 * scale;

  const [hovered, setHovered] = useState(false);
  const [hoveredGrade, setHoveredGrade] = useState(null);

  const { grades } = distribution;
  const { letterGrades, gradeX, countY, gpaX, gradeAtX } = areaChartScale({
    grades,
    width: AREA_GRAPH_WIDTH,
    height: AREA_GRAPH_HEIGHT,
  });

  const points = `0,${AREA_GRAPH_HEIGHT} ${letterGrades
    .map(
      (grade) =>
        `${round(gradeX(grade))},${round(countY(grades?.[grade] ?? 0))}`
    )
    .join(" ")} ${AREA_GRAPH_WIDTH},${AREA_GRAPH_HEIGHT}`;

  // add text labels below every major grade (A, B, C, D, F)
  const labelPoints = letterGrades
    .filter((grade) => grade.length === 1)
    .map((grade) => [
      round(gradeX(grade)),
      AREA_GRAPH_HEIGHT + BOTTOM_MARGIN,
      grade,
    ]);

  const averageX = round(gpaX(Number(averageGPA)));

  // get mouse coordinates relative to the graph, in its own units: the graph
  // is drawn smaller than AREA_GRAPH_WIDTH when its card is narrower
  const getMouseCoords = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const unitsPerPixel = AREA_GRAPH_WIDTH / rect.width;
    const x = (e.clientX - rect.left) * unitsPerPixel;
    const y = (e.clientY - rect.top) * unitsPerPixel;
    return { x, y };
  };

  const totalStudents = Object.values(grades).reduce(
    (total, gradeCount) => total + gradeCount,
    0
  );

  const handleMouseMove = (e) => {
    const { x, y } = getMouseCoords(e);

    // get the grade that the mouse is over
    const grade = gradeAtX(x);

    // get the number of students that got that grade
    const gradeCount = grades?.[grade] ?? 0;

    // get the GPA that the mouse is over
    const gpa = letterToGpa(grade);

    // if the mouse is over the graph, show the tooltip
    if (x > 0 && x < AREA_GRAPH_WIDTH && y > 0 && y < AREA_GRAPH_HEIGHT) {
      setHovered(true);
      setHoveredGrade({
        grade,
        gradeCount,
        gpa,
      });
    } else {
      setHoveredGrade(null);
      setHovered(false);
    }
  };
  const handleMouseEnter = () => setHovered(true);
  const handleMouseLeave = () => setHovered(false);

  const hoverCoordinates =
    hovered && hoveredGrade
      ? {
          closestGrade: {
            y: countY(hoveredGrade.gradeCount),
            x: gradeX(hoveredGrade.grade),
          },
        }
      : {};

  return (
    <svg
      role={"img"}
      aria-label={chartLabel({
        title: "Students by letter grade",
        grades,
        shown: [...letterGrades].reverse(),
      })}
      height={AREA_GRAPH_HEIGHT + BOTTOM_MARGIN}
      width={AREA_GRAPH_WIDTH}
      viewBox={`0 0 ${AREA_GRAPH_WIDTH} ${AREA_GRAPH_HEIGHT + BOTTOM_MARGIN}`}
      // the hover marker is centred on the data point, which sits on the edge
      // of the chart for the first, last and most common grade
      style={{ ...SHRINK_TO_FIT, overflow: "visible" }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseMove={handleMouseMove}
    >
      <line
        x1={averageX}
        y1={0}
        x2={averageX}
        y2={AREA_GRAPH_HEIGHT}
        style={{
          stroke: "rgba(0, 0, 0, 0.25)",
          strokeWidth: 1,
        }}
      />
      <polygon
        points={points}
        style={{
          opacity: 0.7,
          fill: `url("#${TRAFFIC_LIGHT_ID}")`,
        }}
      />
      {labelPoints.map(([x, y, grade]) => (
        <text
          key={`label-${grade}`}
          aria-hidden
          x={Math.max(3, Math.min(AREA_GRAPH_WIDTH - 5, x))}
          // if the text is off the top of the graph, move it down
          y={Math.max(y, 10)}
          style={{
            textAnchor: "middle",
            fontSize: 9,
            userSelect: "none",
            fontWeight: 500,
            fill: AXIS_LABEL_COLOR,
          }}
        >
          {grade}
        </text>
      ))}
      {hovered && hoveredGrade && (
        <g aria-hidden>
          <line
            x1={0}
            y1={hoverCoordinates.closestGrade.y}
            x2={AREA_GRAPH_WIDTH}
            y2={hoverCoordinates.closestGrade.y}
            style={{
              stroke: "rgba(0, 0, 0, 0.025)",
              strokeWidth: 4,
            }}
          />
          <line
            x1={hoverCoordinates.closestGrade.x}
            y1={0}
            x2={hoverCoordinates.closestGrade.x}
            y2={AREA_GRAPH_HEIGHT + BOTTOM_MARGIN}
            style={{
              stroke: "rgba(0, 0, 0, 0.1)",
              strokeWidth: 4,
            }}
          />
          <circle
            cx={hoverCoordinates.closestGrade.x}
            cy={hoverCoordinates.closestGrade.y}
            r={3}
            style={{
              fill: "rgba(0, 0, 0, 0.5)",
            }}
          />
          <text
            x={AREA_GRAPH_WIDTH / 2}
            y={AREA_GRAPH_HEIGHT / 4}
            style={{
              textAnchor: "middle",
              dominantBaseline: "middle",
              fontSize: 12,
              userSelect: "none",
              fontWeight: "bold",
              fill: "#1B202B",
            }}
          >
            {gradeHoverText({ ...hoveredGrade, totalStudents })}
          </text>
        </g>
      )}
    </svg>
  );
};
