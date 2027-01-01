import React, { useSyncExternalStore } from "react";
import { Heading, useMediaQuery, VStack } from "@chakra-ui/react";
import { shareImageUrl } from "../../lib/canonicalUrl.mjs";
import { deptUrl } from "../../lib/sitemapUrls.mjs";
import { sumGrades } from "../../lib/gpa.mjs";
import { departmentDescription } from "../../lib/pageDescriptions.mjs";
import {
  getClassCardsInDept,
  getClassesWithoutGradesInDept,
  getDeptInfo,
} from "../../lib/db";
import { count } from "../../lib/count.mjs";
import { historyEntryStore } from "../../lib/historyEntryStore.mjs";
import { searchPagePath } from "../../lib/searchPagePath.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import ClassesWithoutGrades from "../../components/ClassesWithoutGrades";
import { distributionsToCards } from "../../components/distributionsToCards";
import SearchPage from "../../components/Search/SearchPage";
import SectionDivider from "../../components/SectionDivider";
import ShowMore from "../../components/ShowMore";
import SortControl from "../../components/SortControl";

// The classes arrive in course number order, which is the order of "NONE".
const SORT_OPTIONS = [
  { value: "NONE", label: "Course number" },
  { value: "HIGHEST_GPA", label: "Highest GPA" },
];
const sortStore = historyEntryStore("NONE");

export default function Dept({ deptData }) {
  const {
    dept_abbr: deptAbbr,
    dept_name: deptName,
    distributions,
    classesWithoutGrades,
  } = deptData;
  const [isMobile] = useMediaQuery("(max-width: 550px)");
  const sort = useSyncExternalStore(
    sortStore.subscribe,
    sortStore.get,
    sortStore.getOnServer
  );

  // map all class distribution to a proper format:
  const formattedDistributions = distributions.map((dist) => ({
    ...dist,
    grades: dist.total_grades,
    students: dist.total_students,
    title: `${dist.dept_abbr} ${dist.course_num}: ${dist.class_desc}`,
    href: `/class/${dist.dept_abbr}${dist.course_num}`,
  }));

  const totalDistribution = {
    grades: sumGrades(formattedDistributions.map((dist) => dist.grades)),
    students: distributions.reduce(
      (acc, curr) => acc + (curr.total_students || 0),
      0
    ),
    title: `Overall Classes in ${deptAbbr}`,
    isSummary: true,
    info: "This total also includes classes that may not currently be offered.",
    distribution_id: deptAbbr,
  };

  // The total of a single class is that class's own card over again, and its
  // note about other classes would not be true.
  const hasTotal = formattedDistributions.length !== 1;
  const totalDistributions =
    hasTotal && distributionsToCards([totalDistribution], isMobile);

  const renderedDistributions = distributionsToCards(
    formattedDistributions,
    isMobile,
    sort
  );

  return (
    <SearchPage
      title={`${deptAbbr}: ${deptName} | Gopher Grades`}
      description={departmentDescription({
        ...deptData,
        classes: distributions.length,
      })}
      url={deptUrl(deptData)}
      imageURL={shareImageUrl(`/api/image/dept/${deptAbbr}`)}
    >
      <Heading key={deptAbbr} as={"h1"} my={4}>
        {deptAbbr}: {deptName}
      </Heading>
      <VStack spacing={4} align={"start"} pb={4} minH={"60vh"}>
        {totalDistributions}
        {hasTotal && <SectionDivider />}
        {distributions.length > 1 && (
          <SortControl
            label={count(distributions.length, "class", "classes")}
            options={SORT_OPTIONS}
            value={sort}
            onChange={sortStore.set}
          />
        )}
        <ShowMore key={deptAbbr} itemName={"courses"}>
          {renderedDistributions}
        </ShowMore>
        {classesWithoutGrades.length > 0 && (
          <>
            <SectionDivider />
            <ClassesWithoutGrades
              deptAbbr={deptAbbr}
              classes={classesWithoutGrades}
            />
          </>
        )}
      </VStack>
    </SearchPage>
  );
}

export async function getServerSideProps({ res, params }) {
  const { deptCode } = params;

  const info = await getDeptInfo(deptCode);

  if (info.length === 0) {
    return {
      redirect: {
        destination: searchPagePath(deptCode),
        permanent: false,
      },
    };
  }

  const [distributions, classesWithoutGrades] = await Promise.all([
    getClassCardsInDept(deptCode),
    getClassesWithoutGradesInDept(deptCode),
  ]);

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  return {
    props: {
      deptData: {
        ...info[0],
        distributions,
        classesWithoutGrades,
      },
    },
  };
}
