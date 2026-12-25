import React from "react";
import {
  Box,
  Collapse,
  Divider,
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
import SearchBar from "../../components/Search/SearchBar";
import { getClassInfo, getDistribution } from "../../lib/db";
import { firstQueryValue } from "../../lib/queryParam.mjs";
import { searchPagePath } from "../../lib/searchPagePath.mjs";
import { filterByInstructor } from "../../lib/instructorFilter.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import { distributionsToCards } from "../../components/distributionsToCards";
import { useSearch } from "../../components/Search/useSearch";
import SearchResults from "../../components/Search/SearchResults";
import SRTValues from "../../components/SRTValues";
import ShowMore from "../../components/ShowMore";

const SPECIAL_TAGS = ["Honors", "Freshman Seminar", "Topics Course"];

const DepartmentButton = ({ deptAbbr }) => (
  <ChakraLink
    as={NextLink}
    href={`/dept/${deptAbbr}`}
    style={{
      fontWeight: "900",
    }}
    _after={{
      content: '" "',
      display: "inline",
    }}
  >
    {deptAbbr}
  </ChakraLink>
);

export default function Class({ classData, staticFilter }) {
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
  const {
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  } = useSearch();

  // Sections with no named instructor are filed under this placeholder.
  const hasUnknownInstructor = distributions.some(
    (dist) => dist.professor_name === "Unknown Instructor"
  );

  const totalDistributions = distributionsToCards(
    [
      {
        grades: classData.total_grades,
        students: classData.total_students,
        title: "All Instructors",
        distribution_id: classData.id,
        isSummary: true,
        info: hasUnknownInstructor
          ? "This total also includes data from semesters with unknown instructors."
          : undefined,
      },
    ],
    isMobile,
    "NONE",
    !!staticFilter
  );

  const pageLayoutProps = {
    title: `${classDesc} (${className}) | GopherGrades`,
    description: classDescription(classData),
    url: classUrl(classData),
    imageURL: shareImageUrl(`/api/image/class/${deptAbbr}${classNumber}`),
  };

  const formattedDistributions = distributions.map((dist) => ({
    ...dist,
    href: `/inst/${dist.professor_id}`,
    title: dist.professor_name,
    rating: dist.professor_RMP_score,
  }));

  if (staticFilter === "all")
    return (
      <PageLayout {...pageLayoutProps} scriptOnly>
        {totalDistributions}
      </PageLayout>
    );
  if (staticFilter) {
    const filtered = filterByInstructor(
      formattedDistributions,
      (dist) => dist.title,
      staticFilter
    );

    return (
      <PageLayout {...pageLayoutProps} scriptOnly>
        {distributionsToCards(filtered, isMobile, "NONE", true)}
      </PageLayout>
    );
  }

  const renderedDistributions = distributionsToCards(
    formattedDistributions,
    isMobile
  );

  const libEdTags = libEds
    .sort(
      (a, b) =>
        SPECIAL_TAGS.includes(b.name) - SPECIAL_TAGS.includes(a.name) ||
        a.name.localeCompare(b.name)
    )
    .map((libEd) => (
      <Tag
        key={libEd.id}
        colorScheme={SPECIAL_TAGS.includes(libEd.name) ? "yellow" : "blue"}
        variant={"solid"}
        size={"sm"}
        minH={6}
      >
        {libEd.name}
      </Tag>
    ));

  return (
    <PageLayout {...pageLayoutProps}>
      <Box py={8} align={"start"} width={"100%"}>
        <SearchBar value={search} onChange={handleChange} />
        <SearchResults
          searchResults={searchResults}
          search={search}
          onRetry={() => handleChange(search)}
          pageShown={[showPage, setShowPage]}
        />
        <Collapse
          in={showPage}
          animateOpacity
          style={{
            width: "100%",
            paddingRight: 10,
            paddingLeft: 10,
          }}
        >
          <Heading as={"h1"} mt={4}>
            <DepartmentButton deptAbbr={deptAbbr} />
            {classNumber}: {classDesc}
          </Heading>
          <Flex mt={1} gap={2} wrap={"wrap"}>
            {creditMin !== null && (
              <Tag size={"md"}>{creditLabel(creditMin, creditMax)}</Tag>
            )}
            {libEdTags}
          </Flex>
          <Text mt={4} mb={2} fontSize={"sm"} whiteSpace={"pre-line"}>
            {catalogDescription(onestopDesc)}
          </Text>
          <Text mb={4} fontSize={"sm"}>
            {onestop && (
              <ChakraLink
                as={NextLink}
                href={onestop}
                isExternal
                color={"gray.600"}
              >
                View on University Catalog
                <ExternalLinkIcon mx={1} mb={1} />
              </ChakraLink>
            )}
          </Text>
          <VStack spacing={4} align={"start"} pb={4} minH={"50vh"}>
            {totalDistributions}
            <SRTValues srtValues={srtVals} />
            <Divider
              orientation={"horizontal"}
              style={{
                borderColor: "#49080F",
                borderBottomWidth: 1,
                opacity: 0.15,
              }}
            />
            <ShowMore key={classData.id} itemName={"instructors"}>
              {renderedDistributions}
            </ShowMore>
          </VStack>
        </Collapse>
      </Box>
    </PageLayout>
  );
}

export async function getServerSideProps({ res, params, query }) {
  if (!params.classCode) {
    return {
      redirect: {
        destination: `/`,
        permanent: false,
      },
    };
  }

  const { classCode } = params;
  const staticFilter = firstQueryValue(query.static);

  const info = await getClassInfo(classCode);

  if (info.length === 0 && !staticFilter) {
    return {
      redirect: {
        destination: searchPagePath(classCode),
        permanent: false,
      },
    };
  }
  if (info.length === 0 && staticFilter) {
    return {
      notFound: true,
    };
  }

  const distributions = await getDistribution(classCode);

  if (staticFilter && staticFilter !== "all") {
    const filtered = filterByInstructor(
      distributions,
      (dist) => dist.professor_name,
      staticFilter
    );
    if (filtered.length === 0) {
      return {
        notFound: true,
      };
    }
  }

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  return {
    props: {
      classData: {
        ...info[0],
        distributions,
      },
      staticFilter: staticFilter ?? null,
    },
  };
}
