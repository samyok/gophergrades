import { ImageResponse } from "@vercel/og";
import { GPA_MAP } from "../../../../lib/letterTo";
import Stats from "../../../../components/Stats";
import { DATA_CACHE_CONTROL } from "../../../../lib/cacheControl.mjs";
import { fetchPreviewData } from "../../../../lib/previewData.mjs";

export const config = {
  runtime: "experimental-edge",
};

// Make sure the font exists in the specified path:
const IBMPlexSans = fetch(
  new URL("../../../../assets/IBMPlexSans-Bold.ttf", import.meta.url)
).then((res) => res.arrayBuffer());

export default async function handler(req) {
  // get classCode
  const { searchParams } = new URL(req.url);
  const deptCode = searchParams.get("deptCode");

  if (!deptCode) return null;

  const deptData = await fetchPreviewData(
    new URL(`/api/dept/${deptCode}`, req.url)
  );

  if (!deptData) return new Response("Department not found", { status: 404 });

  // calculate the average GPA:

  const grades = deptData.distributions.reduce(
    (acc, curr) => ({
      ...acc,
      ...Object.fromEntries(
        Object.entries(curr.total_grades).map(([key, val]) => [
          key,
          (acc[key] || 0) + val,
        ])
      ),
    }),
    {}
  );

  const impactingGrades = Object.entries(grades ?? {}).filter(([grade]) =>
    Object.keys(GPA_MAP).includes(grade)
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

  const totalStudents = Object.values(grades).reduce(
    (acc, count) => acc + count,
    0
  );

  const dist = {
    grades,
    students: totalStudents,
    isSummary: false,
  };

  const stats = Stats({ distribution: dist, isMobile: false, isStatic: true });
  const hasGrades = !Number.isNaN(averageGPA) && averageGPA > 0;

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
            fontSize: 65,
            marginTop: 0,
            marginRight: 20,
            marginLeft: 20,
          }}
        >
          {deptData.dept_abbr}: {deptData.dept_name}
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
