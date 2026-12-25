import { MetadataRoute } from "next";
import {
  getEveryClassCode,
  getEveryDepartmentCode,
  getEveryProfessorCode,
} from "../lib/db";
import {
  classUrl,
  deptUrl,
  isDisabledUrl,
  profUrl,
} from "../lib/sitemapUrls.mjs";

const getAllRoutes = async () => {
  const courses = await getEveryClassCode();
  const courseXML = courses.map((course: Parameters<typeof classUrl>[0]) => ({
    url: classUrl(course),
    changeFrequency: "yearly",
  }));

  const profs = await getEveryProfessorCode();
  const profXML = profs.map((prof: Parameters<typeof profUrl>[0]) => ({
    url: profUrl(prof),
    changeFrequency: "yearly",
  }));

  const depts = await getEveryDepartmentCode();
  const deptXML = depts.map((dept: Parameters<typeof deptUrl>[0]) => ({
    url: deptUrl(dept),
    changeFrequency: "yearly",
  }));

  const indexPage = {
    url: "https://umn.lol/",
    changeFrequency: "monthly",
  };

  return [indexPage, ...courseXML, ...profXML, ...deptXML].filter(
    ({ url }) => !isDisabledUrl(url)
  );
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // get number of items in the sitemap and divide by 10000 (Google's limit is 50000, so we stay well below that)
  const sm = await getAllRoutes();
  // const sitemapChunks = [];
  // const chunkSize = 10000;
  // for (let i = 0; i < sm.length; i += chunkSize) {
  //   sitemapChunks.push(sm.slice(i, i + chunkSize));
  // }
  return sm;
  // return sitemapChunks.map((_, index) => ({
  //   id: index,
  // }));
}

// export default async function sitemap({ id }) {
//   const sm = await getAllRoutes();
//   const sitemapChunks = [];
//   const chunkSize = 10000;
//   for (let i = 0; i < sm.length; i += chunkSize) {
//     sitemapChunks.push(sm.slice(i, i + chunkSize));
//   }
//   return sitemapChunks[id];
// }
