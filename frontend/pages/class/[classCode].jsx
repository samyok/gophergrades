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
import {
  hasUnknownAmongNamed,
  staticEmbedData,
} from "../../lib/staticEmbed.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import { distributionsToCards } from "../../components/distributionsToCards";
import { useSearch } from "../../components/Search/useSearch";
import SearchResults, {
  SearchSwapArea,
} from "../../components/Search/SearchResults";
import SRTValues from "../../components/SRTValues";
import ShowMore from "../../components/ShowMore";
import { tapTarget } from "../../lib/tapTarget.mjs";

// The link is 17px tall; the area below stays inside the 16px gap under it.
const catalogLinkTapTarget = tapTarget({ above: 14, below: 13 });

const SPECIAL_TAGS = ["Honors", "Freshman Seminar", "Topics Course"];
// 12px tag text needs 4.5:1 against its fill, which Chakra's solid blue and
// yellow (white on the 500 shade) miss.
const LIB_ED_TAG_COLORS = { bg: "blue.600", color: "white" };
const SPECIAL_TAG_COLORS = { bg: "yellow.400", color: "rgb(91, 0, 19)" };

const DepartmentButton = ({ deptAbbr }) => (
  <ChakraLink
    as={NextLink}
    href={`/dept/${deptAbbr}`}
    style={{
      fontWeight: "900",
    }}
  >
    {deptAbbr}
  </ChakraLink>
);

export default function Class({ classData, staticFilter, unknownAmongNamed }) {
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

  const totalDistributions = distributionsToCards(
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
  if (staticFilter)
    return (
      <PageLayout {...pageLayoutProps} scriptOnly>
        {distributionsToCards(formattedDistributions, isMobile, "NONE", true)}
      </PageLayout>
    );

  const renderedDistributions = distributionsToCards(
    formattedDistributions,
    isMobile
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
    <PageLayout {...pageLayoutProps} search={showPage ? "" : search}>
      <Box py={8} align={"start"} width={"100%"}>
        <SearchBar value={search} onChange={handleChange} />
        <SearchSwapArea showPage={showPage} searchResults={searchResults}>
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
              <DepartmentButton deptAbbr={deptAbbr} /> {classNumber}:{" "}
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
        </SearchSwapArea>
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
  if (info.length === 0 && staticFilter) {
    return {
      notFound: true,
    };
  }

  const distributions = await getDistribution(classCode);
  const classData = staticFilter
    ? staticEmbedData(info[0], distributions, staticFilter)
    : { ...info[0], distributions };

  if (
    staticFilter &&
    staticFilter !== "all" &&
    classData.distributions.length === 0
  ) {
    return {
      notFound: true,
    };
  }

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  return {
    props: {
      classData,
      staticFilter: staticFilter ?? null,
      unknownAmongNamed: hasUnknownAmongNamed(distributions),
    },
  };
}
