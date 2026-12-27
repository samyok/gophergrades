import { ImageResponse } from "@vercel/og";
import { classImageTitle } from "../../../../lib/classImageTitle";
import { gpaSummary } from "../../../../lib/gpa.mjs";
import Stats from "../../../../components/Stats";
import { DATA_CACHE_CONTROL } from "../../../../lib/cacheControl.mjs";
import {
  fetchPreviewData,
  previewDataUrl,
} from "../../../../lib/previewData.mjs";
import { isClassCode } from "../../../../lib/previewIds.mjs";

export const config = {
  runtime: "edge",
};

// Make sure the font exists in the specified path:
const IBMPlexSans = fetch(
  new URL("../../../../assets/IBMPlexSans-Bold.ttf", import.meta.url)
).then((res) => res.arrayBuffer());

export default async function handler(req) {
  // get classCode
  const { searchParams } = new URL(req.url);
  const classCode = searchParams.get("classCode");

  if (!classCode) return null;

  const classData =
    isClassCode(classCode) &&
    (await fetchPreviewData(previewDataUrl("class", classCode, req.url)));

  if (!classData) return new Response("Class not found", { status: 404 });

  // calculate the average GPA:

  const grades = classData.total_grades;

  const { averageGPA, averageGradeLetter } = gpaSummary(grades);

  const dist = {
    grades: classData.total_grades,
    students: classData.total_students,
    isSummary: false,
  };

  const stats = Stats({ distribution: dist, isMobile: false, isStatic: true });
  const hasGrades = !Number.isNaN(averageGPA) && averageGPA > 0;

  // long descriptions would wrap onto a third line and crowd the chart
  const titleFontSize = classData.class_desc.length > 45 ? 48 : 65;

  const space = <span style={{ color: "transparent" }}>i</span>;
  return new ImageResponse(
    (
      <div
        style={{
          fontSize: 48,
          background: "white",
          width: "100%",
          height: "100%",
          display: "flex",
          textAlign: "center",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          backgroundColor: "#FCF9F9",
          paddingBottom: 50,
        }}
      >
        <h1
          style={{
            fontWeight: "bold",
            color: "#5B0013",
            fontSize: titleFontSize,
            marginTop: 0,
            marginRight: 20,
            marginLeft: 20,
          }}
        >
          {classImageTitle(classData)}
        </h1>
        {hasGrades && (
          <p
            style={{
              color: "black",
              // flexGrow: 1,
              // position: "absolute",
              // top: -30,
              // left: "50%",
              // transform: "translate(-50%, 0)",
              fontSize: "24px",
              margin: "0 0 20px",
              padding: "5px 10px 12.5px 10px",
              // border: "1px solid #5B0013",
              borderRadius: "8px",
              backgroundColor: "rgba(200, 40, 123, 0.2)",
            }}
          >
            {averageGradeLetter} Average ({averageGPA})
          </p>
        )}

        {/* {chart} */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "flex-end",
            gap: 48,
          }}
        >
          {stats.BarChart}
          {stats.Component}
        </div>

        <p
          style={{
            fontSize: "30px",
            fontFamily: "Inter, sans-serif",
            position: "absolute",
            bottom: -30,
            right: 15,
            opacity: 0.7,
          }}
        >
          Visit{space}
          <span
            style={{
              color: "#5B0013",
              textDecoration: "underline",
            }}
          >
            umn.lol
          </span>
          {space}
          for more info!
        </p>
      </div>
    ),
    {
      width: 1200,
      height: 600,
      fonts: [
        {
          name: "IBM Plex Sans",
          data: await IBMPlexSans,
          style: "bold",
        },
      ],
      emoji: "twemoji",
      headers: { "Cache-Control": DATA_CACHE_CONTROL },
    }
  );
}
