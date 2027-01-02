import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect } from "react";
import { pageUrl, shareImageUrl } from "../../lib/canonicalUrl.mjs";
import { showTabTitle } from "../../lib/tabTitle.mjs";

const DEFAULT_TITLE =
  "Gopher Grades - Updated University of Minnesota Grade Data";
const DEFAULT_DESC = "View grades for past classes, instructors, and more.";
const DEFAULT_IMAGE = shareImageUrl("/images/share-preview.png");
// The default picture is 1200x630; every other one is drawn by
// lib/previewImage.jsx at 1200x600.
const IMAGE_WIDTH = 1200;
const imageHeight = (imageURL) => (imageURL === DEFAULT_IMAGE ? 630 : 600);

const MyHeading = ({
  title,
  description = DEFAULT_DESC,
  imageURL = DEFAULT_IMAGE,
  url,
  search,
}) => {
  const router = useRouter();
  const canonical = url ?? pageUrl(router);
  const shareTitle = title || DEFAULT_TITLE;
  // only the tab follows a search: what a link shares is still the page
  const tabTitle = search
    ? `${search.trim()} - Search | Gopher Grades`
    : shareTitle;
  // next/head rewrites the one <title> in place, which a late translation of
  // an earlier title can then overwrite
  useEffect(() => showTabTitle(document, tabTitle), [tabTitle]);

  return (
    <Head>
      <title>{tabTitle}</title>
      <meta name={"description"} content={description} />
      <link rel={"icon"} href={"/favicon.ico"} />
      <link rel={"apple-touch-icon"} href={"/apple-touch-icon.png"} />
      {canonical && <link rel={"canonical"} href={canonical} />}
      <meta name={"theme-color"} content={"#5B0013"} />
      <meta property={"og:type"} content={"website"} />
      {canonical && <meta property={"og:url"} content={canonical} />}
      <meta property={"og:title"} content={shareTitle} />
      <meta property={"og:description"} content={description} />
      {imageURL && (
        <>
          <meta property={"og:image"} content={imageURL} />
          <meta property={"og:image:width"} content={IMAGE_WIDTH} />
          <meta property={"og:image:height"} content={imageHeight(imageURL)} />
          <meta name={"twitter:image"} content={imageURL} />
        </>
      )}
      <meta name={"twitter:card"} content={"summary_large_image"} />
      {canonical && <meta name={"twitter:url"} content={canonical} />}
      <meta name={"twitter:title"} content={shareTitle} />
      <meta name={"twitter:description"} content={description} />
    </Head>
  );
};
export default MyHeading;
