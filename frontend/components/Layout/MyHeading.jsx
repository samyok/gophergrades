import Head from "next/head";
import { useRouter } from "next/router";
import { pageUrl, shareImageUrl } from "../../lib/canonicalUrl.mjs";

const DEFAULT_TITLE =
  "Gopher Grades - Updated University of Minnesota Grade Data";
const DEFAULT_DESC = "View grades for past classes, professors, and more.";

const MyHeading = ({
  title,
  description = DEFAULT_DESC,
  imageURL = shareImageUrl("/images/share-preview.png"),
  url,
}) => {
  const router = useRouter();
  const canonical = url ?? pageUrl(router);

  return (
    <Head>
      <title>{title || DEFAULT_TITLE}</title>
      <meta name={"description"} content={description} />
      <link rel={"icon"} href={"/favicon.ico"} />
      {canonical && <link rel={"canonical"} href={canonical} />}
      <meta name={"theme-color"} content={"#5B0013"} />
      <meta property={"og:type"} content={"website"} />
      {canonical && <meta property={"og:url"} content={canonical} />}
      <meta property={"og:title"} content={title || DEFAULT_TITLE} />
      <meta property={"og:description"} content={description} />
      {imageURL && (
        <>
          <meta property={"og:image"} content={imageURL} />
          <meta property={"twitter:image"} content={imageURL} />
        </>
      )}
      <meta property={"twitter:card"} content={"summary_large_image"} />
      {canonical && <meta property={"twitter:url"} content={canonical} />}
      <meta property={"twitter:title"} content={title || DEFAULT_TITLE} />
      <meta property={"twitter:description"} content={description} />
      {/* eslint-disable-next-line @next/next/no-sync-scripts */}
    </Head>
  );
};
export default MyHeading;
