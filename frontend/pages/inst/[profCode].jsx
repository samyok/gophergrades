import React from "react";
import { Heading, useMediaQuery, VStack, Wrap } from "@chakra-ui/react";
import { shareImageUrl } from "../../lib/canonicalUrl.mjs";
import { profUrl } from "../../lib/sitemapUrls.mjs";
import { sumGrades } from "../../lib/gpa.mjs";
import { instructorDescription } from "../../lib/pageDescriptions.mjs";
import {
  getInstructorClassCards,
  getInstructorInfo,
  getInstructorSmallClasses,
} from "../../lib/db";
import { isInstructorId } from "../../lib/instructorId.mjs";
import { searchPagePath } from "../../lib/searchPagePath.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import { distributionsToCards } from "../../components/distributionsToCards";
import SearchPage from "../../components/Search/SearchPage";
import BigNumberCard from "../../components/BigNumberCard";
import SectionDivider from "../../components/SectionDivider";
import ShowMore from "../../components/ShowMore";
import SmallSections from "../../components/SmallSections";
import ReportProblem from "../../components/ReportProblem";

export default function Prof({ profData }) {
  const {
    id,
    name,
    distributions,
    smallClasses,
    RMP_link: RMPLink,
    RMP_score: RMPScore,
    RMP_diff: RMPDiff,
  } = profData;
  const [isMobile] = useMediaQuery("(max-width: 550px)");

  // map all class distribution to a proper format:
  const formattedDistributions = distributions
    .map((dist) => ({
      ...dist,
      title: `${dist.dept_abbr} ${dist.course_num}: ${dist.class_desc}`,
      href: `/class/${dist.dept_abbr}${dist.course_num}`,
    }))
    // sort by number of students
    .sort((a, b) => b.students - a.students);

  const totalDistribution = {
    grades: sumGrades(formattedDistributions.map((dist) => dist.grades)),
    students: formattedDistributions.reduce(
      (acc, curr) => acc + (curr.students || 0),
      0
    ),
    title: "All Classes",
    isSummary: true,
    info: "This total also includes classes that they may not teach anymore.",
    distribution_id: id,
  };

  // The total of a single class is that class's own card over again, and its
  // note about other classes would not be true.
  const hasTotal = formattedDistributions.length !== 1;
  const totalDistributions =
    hasTotal && distributionsToCards([totalDistribution], isMobile);

  const renderedDistributions = distributionsToCards(
    formattedDistributions,
    isMobile,
    "NONE"
  );

  return (
    <SearchPage
      title={`${name} | Gopher Grades`}
      description={instructorDescription({
        name,
        classes: distributions.length,
        students: totalDistribution.students,
      })}
      url={profUrl(profData)}
      imageURL={shareImageUrl(`/api/image/prof/${id}`)}
    >
      <Heading as={"h1"} my={4}>
        {name}
      </Heading>
      <VStack spacing={4} align={"start"} pb={4} minH={"60vh"}>
        {totalDistributions}

        {RMPScore && (
          <Wrap spacing={"8px"} width={"100%"} overflow={"visible"} mb={2}>
            <BigNumberCard
              href={RMPLink}
              source={"Rate My Professors"}
              val={RMPScore.toFixed(1)}
              outOf={5}
            />
            <BigNumberCard
              href={RMPLink}
              source={"Difficulty"}
              val={RMPDiff.toFixed(1)}
              outOf={5}
            />
          </Wrap>
        )}
        {(hasTotal || RMPScore) && <SectionDivider />}
        <ShowMore key={id} itemName={"classes"}>
          {renderedDistributions}
        </ShowMore>
        {smallClasses.length > 0 && (
          <>
            <SectionDivider />
            <SmallSections rows={smallClasses} variant={"classes"} />
          </>
        )}
        <ReportProblem
          key={`report-${id}`}
          shows={{ grades: true, ratings: !!RMPScore }}
        />
      </VStack>
    </SearchPage>
  );
}

export async function getServerSideProps({ res, params }) {
  const { profCode } = params;

  const info = isInstructorId(profCode)
    ? await getInstructorInfo(profCode)
    : [];

  if (info.length === 0) {
    return {
      redirect: {
        destination: searchPagePath(profCode),
        permanent: false,
      },
    };
  }

  const [distributions, smallClasses] = await Promise.all([
    getInstructorClassCards(profCode),
    getInstructorSmallClasses(profCode),
  ]);

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  return {
    props: {
      profData: {
        ...info[0],
        distributions,
        smallClasses,
      },
    },
  };
}
