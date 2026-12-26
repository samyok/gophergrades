import {
  getEveryClassCode,
  getEveryDepartmentCode,
  getEveryProfessorCode,
} from "../lib/db";
import { DATA_CACHE_CONTROL } from "../lib/cacheControl.mjs";
import {
  classUrl,
  deptUrl,
  isDisabledUrl,
  profUrl,
  sitemapXml,
} from "../lib/sitemapUrls.mjs";

// The response is written in getServerSideProps, so there is nothing to render.
export default function Sitemap() {
  return null;
}

const buildSitemap = async () => {
  const [courses, profs, depts] = await Promise.all([
    getEveryClassCode(),
    getEveryProfessorCode(),
    getEveryDepartmentCode(),
  ]);

  const entries = [
    { url: "https://umn.lol/", changeFrequency: "monthly" },
    ...[
      ...courses.map(classUrl),
      ...profs.map(profUrl),
      ...depts.map(deptUrl),
    ].map((url) => ({ url, changeFrequency: "yearly" })),
  ].filter(({ url }) => !isDisabledUrl(url));

  return sitemapXml(entries);
};

// The grade database only changes with a deployment, so the sitemap is built
// once per server instance rather than on every request.
let sitemap;

export async function getServerSideProps({ res }) {
  sitemap ??= buildSitemap().catch((error) => {
    sitemap = undefined;
    throw error;
  });

  res.setHeader("Content-Type", "application/xml");
  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  res.end(await sitemap);

  return { props: {} };
}
