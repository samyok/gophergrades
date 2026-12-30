import { readFile } from "fs/promises";
import path from "path";
import { ImageResponse } from "next/og";
import Stats from "../components/Stats";
import { DATA_CACHE_CONTROL } from "./cacheControl.mjs";
import { hasAverage } from "./gradeSummary.mjs";

// Make sure the font exists in the specified path:
const IBMPlexSans = readFile(
  path.join(process.cwd(), "assets/IBMPlexSans-Bold.ttf")
);

const previewImage = async ({ title, titleFontSize = 65, grades }) => {
  const stats = Stats({
    distribution: { grades },
    isMobile: false,
    isStatic: true,
  });
  const { averageGPA, averageGradeLetter } = stats;
  const hasGrades = hasAverage(stats);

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
 * Builds the handler of a link preview image route. The route says which
 * query parameter holds the id, how to validate it, how to load the record
 * and how that record becomes a title and a grade map; the 404 and the
 * image layout are the same for every route. `load` resolves to null for an
 * unknown id and `describe` returns { title, grades } plus an optional
 * titleFontSize.
 */
export const previewImageHandler =
  ({ param, isId, load, notFound, describe }) =>
  async (req, res) => {
    const id = req.query[param];
    const data = isId(id) ? await load(id) : null;

    if (!data) {
      res
        .status(404)
        .setHeader("Content-Type", "text/plain;charset=UTF-8")
        .send(notFound);
      return;
    }

    const image = await previewImage(describe(data));
    res.setHeader("Content-Type", image.headers.get("Content-Type"));
    res.setHeader("Cache-Control", image.headers.get("Cache-Control"));
    res.send(Buffer.from(await image.arrayBuffer()));
  };
