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

export async function getServerSideProps({ res }) {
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

  res.setHeader("Content-Type", "application/xml");
  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  res.end(sitemapXml(entries));

  return { props: {} };
}
