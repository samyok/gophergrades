import {
  Box,
  Button,
  chakra,
  Flex,
  Heading,
  Spinner,
  Text,
  useMediaQuery,
  VisuallyHidden,
  VStack,
} from "@chakra-ui/react";
import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Card from "../Card";
import Collapse from "../Collapse";
import { searchDurations } from "../../lib/config";
import { extensionBannerDismissed } from "../../lib/extensionBannerDismissal.mjs";
import { searchStatusMessage } from "../../lib/searchStatus.mjs";

const ChromeExtensionBanner = dynamic(import("../ChromeExtensionBanner"), {
  ssr: false,
});

const NARROW_SCREEN = "(max-width: 550px)";

// A narrow screen never shows the extension banner, but its Collapse starts
// open in the server's HTML and takes time to close. Left in the layout until
// then, it would let go of its place in the list under results already shown.
const BannerCollapse = chakra(Collapse, {
  baseStyle: {
    [`@media ${NARROW_SCREEN}`]: { display: "none !important" },
  },
});

// Holds the results and the page they replace. Each closes before the other
// has opened, so this area fills the screen while a search is loading, and
// lets go only once the swap is over. The footer then never rises into view
// in between, and every settled layout keeps its own height.
export const SearchSwapArea = ({ showPage, searchResults, children }) => {
  const loading = !showPage && searchResults === null;
  let releaseDelay = 0;
  if (showPage) releaseDelay = searchDurations.enter;
  else if (!loading) releaseDelay = searchDurations.exit;
  return (
    <Box
      minH={loading ? "100vh" : 0}
      transition={`min-height 0s ${releaseDelay}s`}
      _mediaReduceMotion={{ transition: "none" }}
    >
      {children}
    </Box>
  );
};

// The title of a class without grades, with a note that is kept whole: on a
// narrow screen it moves under the title instead of breaking in two.
const NoGradesTitle = ({ children }) => (
  <Flex as={"span"} wrap={"wrap"} columnGap={2} alignItems={"baseline"}>
    <span>{children}</span>
    <Text as={"span"} fontSize={"sm"} color={"gray.600"} whiteSpace={"nowrap"}>
      No grades released
    </Text>
  </Flex>
);

const Classes = ({ searchResults, onNavigate }) => {
  if (
    searchResults === null ||
    !searchResults.success ||
    searchResults.data.classes?.length === 0
  ) {
    return null;
  }

  return (
    <VStack spacing={2} width={"100%"} align={"start"}>
      <Heading size={"md"} pt={4}>
        Classes
      </Heading>
      {searchResults.data.classes.map((row) => (
        <Card
          key={row.class_name}
          href={`/class/${row.class_name.replace(/ /g, "")}`}
          onNavigate={onNavigate}
        >
          {row.no_grades ? (
            <NoGradesTitle>
              {row.class_name} - {row.class_desc}
            </NoGradesTitle>
          ) : (
            <>
              {row.class_name} - {row.class_desc}
            </>
          )}
        </Card>
      ))}
    </VStack>
  );
};

const Departments = ({ searchResults, onNavigate }) => {
  if (
    searchResults === null ||
    !searchResults.success ||
    searchResults.data.departments?.length === 0
  ) {
    return null;
  }

  return (
    <VStack spacing={2} width={"100%"} align={"start"}>
      <Heading size={"md"} pt={4}>
        Departments
      </Heading>
      {searchResults.data.departments.map((row) => (
        <Card
          key={row.dept_abbr}
          href={`/dept/${row.dept_abbr}`}
          onNavigate={onNavigate}
        >
          {row.dept_abbr} - {row.dept_name}
        </Card>
      ))}{" "}
    </VStack>
  );
};

const Professors = ({ searchResults, onNavigate }) => {
  if (
    searchResults === null ||
    !searchResults.success ||
    searchResults.data.professors?.length === 0
  ) {
    return null;
  }

  return (
    <VStack spacing={2} width={"100%"} align={"start"}>
      <Heading size={"md"} pt={4}>
        Instructors
      </Heading>
      {searchResults.data.professors.map((row) => (
        <Card key={row.id} href={`/inst/${row.id}`} onNavigate={onNavigate}>
          {row.name}
        </Card>
      ))}{" "}
    </VStack>
  );
};

const SearchError = ({ onRetry }) => (
  <VStack role={"alert"} spacing={3} pt={4} align={"start"}>
    <Heading size={"md"}>We couldn&rsquo;t load your results.</Heading>
    <Text>Something went wrong. Please try again.</Text>
    <Button
      onClick={onRetry}
      variant={"outline"}
      colorScheme={"blackAlpha"}
      color={"rgb(91, 0, 19)"}
    >
      Try again
    </Button>
  </VStack>
);

export default function SearchResults({
  search,
  searchResults,
  onRetry,
  titleAs = "h1",
  pageShown: [showPage, setShowPage],
  // for a page that has nothing on screen for the results to replace
  openAtOnce = false,
}) {
  const handleNavigate = () => {
    setShowPage(true);
  };
  const [showAlert, setShowAlert] = useState(true);
  const [isMobile] = useMediaQuery(NARROW_SCREEN);
  // The headings are rendered only while the search is open or fading out:
  // left in a closed search, its empty title would sit hidden in every page's
  // HTML ahead of the page's own h1.
  const [fadingOut, setFadingOut] = useState(false);
  useEffect(() => {
    if (!showPage) setFadingOut(true);
  }, [showPage]);
  const showHeadings = !showPage || fadingOut;
  // Also the heading's key, so that each search has a heading of its own: a
  // browser translating the page writes its answer into the heading it read,
  // which by then could be showing a later search.
  const searchTitle = `Search Results for \u201c${search.trim()}\u201d`;

  useEffect(() => {
    setShowAlert(!extensionBannerDismissed(window));
  }, []);
  return (
    <>
      {/* outside the Collapse: a status hidden with it would start a search
          already saying "Loading results", and so announce nothing */}
      <VisuallyHidden role={"status"}>
        {showPage ? "" : searchStatusMessage(searchResults)}
      </VisuallyHidden>
      <Collapse
        in={!showPage}
        onAnimationComplete={(variant) => {
          if (variant === "exit") setFadingOut(false);
        }}
        transition={{
          exit: { duration: searchDurations.enter },
          enter: openAtOnce
            ? { duration: 0 }
            : {
                duration: (3 * searchDurations.exit) / 4,
                delay: searchDurations.exit / 8,
              },
        }}
        width={"100%"}
      >
        <VStack
          spacing={4}
          width={"100%"}
          align={"start"}
          px={2}
          pt={2}
          pb={16}
          minH={"75vh"}
        >
          {showHeadings && (
            <Heading
              key={searchTitle}
              as={titleAs}
              pt={4}
              overflowWrap={"anywhere"}
            >
              {searchTitle}
            </Heading>
          )}
          <BannerCollapse
            className={"hide-if-extension-downloaded"}
            in={!isMobile && showAlert}
            style={{
              width: "100%",
            }}
          >
            <ChromeExtensionBanner setShowAlert={setShowAlert} />
          </BannerCollapse>
          {searchResults?.success === false && (
            <SearchError onRetry={onRetry} />
          )}
          {/* no results box: */}
          {searchResults?.success &&
            searchResults.data.classes.length +
              searchResults.data.professors.length +
              searchResults.data.departments.length ===
              0 && (
              <Heading size={"md"} pt={4}>
                No results found.
              </Heading>
            )}
          {/* Loading indicator: */}
          {showHeadings && searchResults === null && (
            <Heading size={"md"} pt={4}>
              <Spinner size={"sm"} mr={2} label={""} />
              Loading...
            </Heading>
          )}
          <Departments
            searchResults={searchResults}
            onNavigate={handleNavigate}
          />
          <Classes searchResults={searchResults} onNavigate={handleNavigate} />
          <Professors
            searchResults={searchResults}
            onNavigate={handleNavigate}
          />
        </VStack>
      </Collapse>
    </>
  );
}
