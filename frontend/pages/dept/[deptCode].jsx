import React from "react";
import {
  Box,
  Collapse,
  Divider,
  Heading,
  useMediaQuery,
  VStack,
} from "@chakra-ui/react";
import PageLayout from "../../components/Layout/PageLayout";
import { shareImageUrl } from "../../lib/canonicalUrl.mjs";
import { deptUrl } from "../../lib/sitemapUrls.mjs";
import { sumGrades } from "../../lib/gpa.mjs";
import { departmentDescription } from "../../lib/pageDescriptions.mjs";
import SearchBar from "../../components/Search/SearchBar";
import { getClassCardsInDept, getDeptInfo } from "../../lib/db";
import { searchPagePath } from "../../lib/searchPagePath.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import { distributionsToCards } from "../../components/distributionsToCards";
import { useSearch } from "../../components/Search/useSearch";
import SearchResults, {
  SearchSwapArea,
} from "../../components/Search/SearchResults";
import ShowMore from "../../components/ShowMore";

export default function Dept({ deptData }) {
  const { dept_abbr: deptAbbr, dept_name: deptName, distributions } = deptData;
  const [isMobile] = useMediaQuery("(max-width: 550px)");

  const {
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  } = useSearch();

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
    "NONE"
  );

  return (
    <PageLayout
      search={showPage ? "" : search}
      title={`${deptAbbr}: ${deptName} | Gopher Grades`}
      description={departmentDescription({
        ...deptData,
        classes: distributions.length,
      })}
      url={deptUrl(deptData)}
      imageURL={shareImageUrl(`/api/image/dept/${deptAbbr}`)}
    >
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
            <Heading as={"h1"} my={4}>
              {deptAbbr}: {deptName}
            </Heading>
            <VStack spacing={4} align={"start"} pb={4} minH={"60vh"}>
              {totalDistributions}
              {hasTotal && (
                <Divider
                  orientation={"horizontal"}
                  style={{
                    borderColor: "#49080F",
                    borderBottomWidth: 1,
                    opacity: 0.15,
                  }}
                />
              )}
              <ShowMore key={deptAbbr} itemName={"courses"}>
                {renderedDistributions}
              </ShowMore>
            </VStack>
          </Collapse>
        </SearchSwapArea>
      </Box>
    </PageLayout>
  );
}

export async function getServerSideProps({ res, params }) {
  if (!params.deptCode) {
    return {
      redirect: {
        destination: `/`,
        permanent: false,
      },
    };
  }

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

  const distributions = await getClassCardsInDept(deptCode);

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  return {
    props: {
      deptData: {
        ...info[0],
        distributions,
      },
    },
  };
}
