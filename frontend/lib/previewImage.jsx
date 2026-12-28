import { ImageResponse } from "@vercel/og";
import Stats from "../components/Stats";
import { DATA_CACHE_CONTROL } from "./cacheControl.mjs";
import { gpaSummary } from "./gpa.mjs";
import { fetchPreviewData, previewDataUrl } from "./previewData.mjs";

// Make sure the font exists in the specified path:
const IBMPlexSans = fetch(
  new URL("../assets/IBMPlexSans-Bold.ttf", import.meta.url)
).then((res) => res.arrayBuffer());

const countStudents = (grades) =>
  Object.values(grades).reduce((acc, count) => acc + count, 0);

const previewImage = async ({
  title,
  titleFontSize = 65,
  grades,
  students = countStudents(grades),
}) => {
  const { averageGPA, averageGradeLetter } = gpaSummary(grades);

  const stats = Stats({
    distribution: { grades, students, isSummary: false },
    isMobile: false,
    isStatic: true,
  });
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
            fontSize: titleFontSize,
            marginTop: 0,
            marginRight: 20,
            marginLeft: 20,
          }}
        >
          {title}
        </h1>
        {hasGrades && (
          <p
            style={{
              color: "black",
              fontSize: "24px",
              margin: "0 0 20px",
              padding: "5px 10px 12.5px 10px",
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
};

/**
 * Builds the edge handler of a link preview image route. The route says
 * which query parameter holds the id, how to validate it, which JSON API
 * record to read and how that record becomes a title and a grade map; the
 * lookup, the 404 and the image layout are the same for every route.
 * `describe` returns { title, grades } plus an optional titleFontSize and
 * students (the grade counts are summed when students is left out).
 */
export const previewImageHandler =
  ({ param, kind, isId, notFound, describe }) =>
  async (req) => {
    const id = new URL(req.url).searchParams.get(param);

    if (!id) return null;

    const data =
      isId(id) && (await fetchPreviewData(previewDataUrl(kind, id, req.url)));

    if (!data) return new Response(notFound, { status: 404 });

    return previewImage(describe(data));
  };
