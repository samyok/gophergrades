import React from "react";
import {
  Box,
  Collapse,
  Divider,
  Heading,
  useMediaQuery,
  VStack,
  Wrap,
} from "@chakra-ui/react";
import PageLayout from "../../components/Layout/PageLayout";
import { shareImageUrl } from "../../lib/canonicalUrl.mjs";
import { profUrl } from "../../lib/sitemapUrls.mjs";
import { sumGrades } from "../../lib/gpa.mjs";
import { instructorDescription } from "../../lib/pageDescriptions.mjs";
import SearchBar from "../../components/Search/SearchBar";
import { getInstructorClassCards, getInstructorInfo } from "../../lib/db";
import { isInstructorId } from "../../lib/instructorId.mjs";
import { searchPagePath } from "../../lib/searchPagePath.mjs";
import { DATA_CACHE_CONTROL } from "../../lib/cacheControl.mjs";
import { distributionsToCards } from "../../components/distributionsToCards";
import { useSearch } from "../../components/Search/useSearch";
import SearchResults, {
  SearchSwapArea,
} from "../../components/Search/SearchResults";
import BigNumberCard from "../../components/BigNumberCard";
import ShowMore from "../../components/ShowMore";

export default function Prof({ profData }) {
  const {
    id,
    name,
    distributions,
    RMP_link: RMPLink,
    RMP_score: RMPScore,
    RMP_diff: RMPDiff,
  } = profData;
  const [isMobile] = useMediaQuery("(max-width: 550px)");

  const {
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  } = useSearch();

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
    title: "All Courses",
    isSummary: true,
    info: "This total also includes classes that they may not teach anymore.",
    distribution_id: id,
  };

  // The total of a single course is that course's own card over again, and
  // its note about other classes would not be true.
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
      title={`${name} | Gopher Grades`}
      description={instructorDescription({
        name,
        classes: distributions.length,
        students: totalDistribution.students,
      })}
      url={profUrl(profData)}
      imageURL={shareImageUrl(`/api/image/prof/${id}`)}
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
              {name}
            </Heading>
            <VStack spacing={4} align={"start"} pb={4} minH={"60vh"}>
              {totalDistributions}

              {RMPScore && (
                <Wrap
                  spacing={"8px"}
                  width={"100%"}
                  overflow={"visible"}
                  mb={2}
                >
                  <BigNumberCard
                    href={RMPLink}
                    source={"Rate My Professor"}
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
              {(hasTotal || RMPScore) && (
                <Divider
                  orientation={"horizontal"}
                  style={{
                    borderColor: "#49080F",
                    borderBottomWidth: 1,
                    opacity: 0.15,
                  }}
                />
              )}
              <ShowMore key={id} itemName={"courses"}>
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
  if (!params.profCode) {
    return {
      redirect: {
        destination: `/`,
        permanent: false,
      },
    };
  }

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

  const distributions = await getInstructorClassCards(profCode);

  res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
  return {
    props: {
      profData: {
        ...info[0],
        distributions,
      },
    },
  };
}
