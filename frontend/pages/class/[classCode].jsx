import React from "react";
import {
  Flex,
  Heading,
  Link as ChakraLink,
  Tag,
  Text,
  useMediaQuery,
  VStack,
} from "@chakra-ui/react";
import NextLink from "next/link";
import { ExternalLinkIcon } from "@chakra-ui/icons";
import PageLayout from "../../components/Layout/PageLayout";
import { shareImageUrl } from "../../lib/canonicalUrl.mjs";
import { classUrl } from "../../lib/sitemapUrls.mjs";
import { classDescription } from "../../lib/pageDescriptions.mjs";
import { creditLabel } from "../../lib/creditLabel.mjs";
import { catalogDescription } from "../../lib/catalogDescription.mjs";
import {
  getClassInfo,
  getDeptInfo,
  getDistribution,
  getSmallSections,
  getSrtPercentiles,
} from "../../lib/db";
import { firstQueryValue } from "../../lib/queryParam.mjs";
import { searchPagePath } from "../../lib/searchPagePath.mjs";
import {
  hasSingleNamedInstructor,
  hasUnknownAmongNamed,
  smallInstructorNotice,
  staticEmbedData,
} from "../../lib/staticEmbed.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import { distributionsToCards } from "../../components/distributionsToCards";
import SearchPage from "../../components/Search/SearchPage";
import SectionDivider from "../../components/SectionDivider";
import SRTValues from "../../components/SRTValues";
import ShowMore from "../../components/ShowMore";
import ReportProblem from "../../components/ReportProblem";
import SmallSections from "../../components/SmallSections";
import SmallSectionsNotice from "../../components/SmallSectionsNotice";
import { tapTarget } from "../../lib/tapTarget.mjs";

// The link is 17px tall; the area below stays inside the 16px gap under it.
const catalogLinkTapTarget = tapTarget({ above: 14, below: 13 });

const SPECIAL_TAGS = ["Honors", "Freshman Seminar", "Topics Course"];
// 12px tag text needs 4.5:1 against its fill, which Chakra's solid blue and
// yellow (white on the 500 shade) miss.
const LIB_ED_TAG_COLORS = { bg: "blue.600", color: "white" };
const SPECIAL_TAG_COLORS = { bg: "yellow.400", color: "rgb(91, 0, 19)" };

// A department whose classes all ran without grades has no page to link to.
const DepartmentButton = ({ deptAbbr, hasPage }) =>
  hasPage ? (
    <ChakraLink
      as={NextLink}
      href={`/dept/${deptAbbr}`}
      style={{
        fontWeight: "900",
      }}
    >
      {deptAbbr}
    </ChakraLink>
  ) : (
    <Text as={"span"} fontWeight={"900"}>
      {deptAbbr}
    </Text>
  );

// A class that only ran in sections with fewer than ten students has no
// grades, so its page is the list of those sections.
const hasGrades = (classData) => classData.total_students > 0;

const NOT_FOUND = { notFound: true };

export default function Class({
  classData,
  smallSections,
  srtPercentiles,
  staticFilter,
  unknownAmongNamed,
  departmentHasPage,
  embedNotice,
}) {
  const {
    class_desc: classDesc,
    onestop_desc: onestopDesc,
    distributions,
    libEds,
    onestop,
    cred_min: creditMin,
    cred_max: creditMax,
    srt_vals: srtVals,
    dept_abbr: deptAbbr,
    course_num: classNumber,
  } = classData;

  const className = `${deptAbbr} ${classNumber}`;

  const [isMobile] = useMediaQuery("(max-width: 550px)");

  const totalDistributions =
    hasGrades(classData) &&
    distributionsToCards(
      [
        {
          grades: classData.total_grades,
          students: classData.total_students,
          title: "All Instructors",
          distribution_id: classData.id,
          isSummary: true,
          info: unknownAmongNamed
            ? "This total also includes data from semesters with unknown instructors."
            : undefined,
        },
      ],
      isMobile,
      "NONE",
      !!staticFilter
    );

  const pageLayoutProps = {
    title: `${classDesc} (${className}) | Gopher Grades`,
    description: classDescription(classData),
    url: classUrl(classData),
    // The share image is the class's grades.
    ...(hasGrades(classData) && {
      imageURL: shareImageUrl(`/api/image/class/${deptAbbr}${classNumber}`),
    }),
  };

  const formattedDistributions = distributions.map((dist) => ({
    ...dist,
    href: `/inst/${dist.professor_id}`,
    title: dist.professor_name,
    rating: dist.professor_RMP_score,
  }));

  if (embedNotice)
    return <SmallSectionsNotice {...pageLayoutProps} {...embedNotice} />;
  if (staticFilter === "all")
    return (
      <PageLayout {...pageLayoutProps} scriptOnly>
        {totalDistributions}
      </PageLayout>
    );
  if (staticFilter)
    return (
      <PageLayout {...pageLayoutProps} scriptOnly>
        {distributionsToCards(formattedDistributions, isMobile, "NONE", true)}
      </PageLayout>
    );

  // The total of a single instructor is that instructor's own card over
  // again, so their card heads the page in its place.
  const hasTotal = !hasSingleNamedInstructor(distributions);
  const instructorCards = (
    <ShowMore key={classData.id} itemName={"instructors"}>
      {distributionsToCards(formattedDistributions, isMobile)}
    </ShowMore>
  );

  const libEdTags = [...libEds]
    .sort(
      (a, b) =>
        SPECIAL_TAGS.includes(b.name) - SPECIAL_TAGS.includes(a.name) ||
        a.name.localeCompare(b.name)
    )
    .map((libEd) => (
      <Tag
        key={libEd.id}
        variant={"solid"}
        size={"sm"}
        minH={6}
        {...(SPECIAL_TAGS.includes(libEd.name)
          ? SPECIAL_TAG_COLORS
          : LIB_ED_TAG_COLORS)}
      >
        {libEd.name}
      </Tag>
    ));

  return (
    <SearchPage {...pageLayoutProps}>
      {/* One text node for ": " would shift the title's glyphs. */}
      {/* prettier-ignore */}
      <Heading key={className} as={"h1"} mt={4}>
        <DepartmentButton deptAbbr={deptAbbr} hasPage={departmentHasPage} /> {classNumber}:{" "}
        {classDesc}
      </Heading>
      <Flex mt={1} gap={2} wrap={"wrap"}>
        {creditMin !== null && (
          <Tag size={"md"}>{creditLabel(creditMin, creditMax)}</Tag>
        )}
        {libEdTags}
      </Flex>
      <Text mt={4} mb={2} fontSize={"sm"} whiteSpace={"pre-line"}>
        {catalogDescription(onestopDesc, classDesc)}
      </Text>
      <Text mb={4} fontSize={"sm"}>
        {onestop && (
          <ChakraLink
            as={NextLink}
            href={onestop}
            isExternal
            color={"gray.600"}
            sx={catalogLinkTapTarget}
          >
            View on University Catalog
            <ExternalLinkIcon mx={1} mb={1} />
          </ChakraLink>
        )}
      </Text>
      <VStack spacing={4} align={"start"} pb={4} minH={"50vh"}>
        {hasGrades(classData) ? (
          <>
            {hasTotal ? totalDistributions : instructorCards}
            <SRTValues srtValues={srtVals} percentiles={srtPercentiles} />
            {hasTotal && (
              <>
                <SectionDivider />
                {instructorCards}
              </>
            )}
            {smallSections.length > 0 && (
              <>
                <SectionDivider />
                <SmallSections instructors={smallSections} />
              </>
            )}
          </>
        ) : (
          <SmallSections instructors={smallSections} onlySections />
        )}
        <ReportProblem
          key={`report-${classData.id}`}
          shows={{
            grades: hasGrades(classData),
            ratings: formattedDistributions.some((dist) => dist.rating),
            course: true,
          }}
        />
      </VStack>
    </SearchPage>
  );
}

export async function getServerSideProps({ res, params, query }) {
  const { classCode } = params;
  // A co-taught section's frame lists its instructors in `instructors`, and
  // names in `static` the one that a site from before that key shows.
  const staticFilter =
    firstQueryValue(query.instructors) ?? firstQueryValue(query.static);

  const info = await getClassInfo(classCode);

  if (info.length === 0 && !staticFilter) {
    return {
      redirect: {
        destination: searchPagePath(classCode),
        permanent: false,
      },
    };
  }
  if (staticFilter && info.length === 0) return NOT_FOUND;

  const distributions = hasGrades(info[0])
    ? await getDistribution(classCode)
    : [];
  const classData = staticFilter
    ? staticEmbedData(info[0], distributions, staticFilter)
    : { ...info[0], distributions };

  // The class exists, so every answer below comes from the grade database.
  // The embed's "no grades for this instructor" 404 is cached with the page:
  // every view of that instructor's sections asks for it.
  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);

  // An embedded card shows grades. Where the class or the section's
  // instructor has none, the frame says why if the site knows, and is the
  // 404 page, which asks for a report, if it does not.
  const hasCard =
    hasGrades(info[0]) &&
    (staticFilter === "all" || classData.distributions.length > 0);
  if (staticFilter && !hasCard) {
    const embedNotice = hasGrades(info[0])
      ? smallInstructorNotice(await getSmallSections(classCode), staticFilter)
      : { instructor: null };
    return embedNotice ? { props: { classData, embedNotice } } : NOT_FOUND;
  }

  return {
    props: {
      classData,
      // An embedded card shows grades, which these sections do not have.
      smallSections: staticFilter ? [] : await getSmallSections(classCode),
      // An embedded frame and a class without grades show no rating cards.
      srtPercentiles:
        staticFilter || !hasGrades(info[0])
          ? {}
          : await getSrtPercentiles(info[0].srt_vals),
      staticFilter: staticFilter ?? null,
      unknownAmongNamed: hasUnknownAmongNamed(distributions),
      // Every class with grades is in a department that has a page.
      departmentHasPage:
        hasGrades(info[0]) || (await getDeptInfo(info[0].dept_abbr)).length > 0,
    },
  };
}
