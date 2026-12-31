import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  chakra,
  Flex,
  Heading,
  Text,
  useSafeLayoutEffect,
  VStack,
} from "@chakra-ui/react";
import Collapse from "../components/Collapse";
import ChromeExtensionBanner from "../components/ChromeExtensionBanner";
import PageLayout from "../components/Layout/PageLayout";
import SearchBar from "../components/Search/SearchBar";
import SearchResults from "../components/Search/SearchResults";
import { useSearch } from "../components/Search/useSearch";
import { searchDurations } from "../lib/config";
import {
  HERO_CLASS,
  HERO_IMAGE,
  HERO_SIZES,
  HERO_SRCSET,
  isHeroHidden,
  preloadHero,
  showHero,
} from "../lib/searchLinkHero.mjs";

const Home = () => {
  const {
    inputRef,
    search,
    searchResults,
    pageShown: [rawShowPage, setShowPage],
    handleChange,
  } = useSearch();

  const showPage = rawShowPage && !search;

  useSafeLayoutEffect(preloadHero, []);

  // A search link keeps its hero out of the first paint (see searchLinkHero)
  // until the page has collapsed it. A hero that reopens before that must be
  // back in the layout before its height is measured for the animation.
  // Such a load has painted no page for its results to replace, so they open
  // at once instead of sliding in over what would be a blank screen.
  const [heroHidden, setHeroHidden] = useState(false);
  useSafeLayoutEffect(() => setHeroHidden(isHeroHidden()), []);
  const revealHero = useCallback(() => {
    showHero();
    setHeroHidden(false);
  }, []);
  const collapsing = useRef(false);
  useSafeLayoutEffect(() => {
    if (!showPage) collapsing.current = true;
    else if (collapsing.current) revealHero();
  }, [showPage, revealHero]);
  // also when leaving for another page before the hero has collapsed
  useEffect(() => showHero, []);

  return (
    <PageLayout search={showPage ? "" : search}>
      <Flex
        alignItems={"start"}
        justifyContent={"space-between"}
        flexDirection={["column", "row-reverse", "row-reverse"]}
      >
        {/* Goldy is first in the HTML, as on a phone: when it arrived after
            the heading, a page painted in between dropped the heading. */}
        <Box ml={[0, -200, -75]} zIndex={-1} alignSelf={"center"}>
          <Collapse
            in={showPage}
            transition={{
              exit: { duration: searchDurations.exit / 2 },
              enter: {
                duration: (3 * searchDurations.enter) / 4,
                delay: searchDurations.enter / 4,
              },
            }}
          >
            <Box
              // the ratio is Goldy's alone, so the padding above it must not
              // count towards it: the box is then as tall before the image
              // arrives as after
              boxSizing={"content-box"}
              pt={[0, 0, showPage ? "calc(50vh - 267px)" : "5px"]}
              width={"650px"}
              transitionDuration={"0.2s"}
              transitionDelay={"0.2s"}
              _mediaReduceMotion={{ transition: "none" }}
              maxW={["75vw", "50vw", "50vw"]}
              opacity={0.34}
              style={{
                aspectRatio: "1762/1403",
              }}
              alignSelf={"center"}
              className={HERO_CLASS}
            >
              <chakra.img
                // before `src`: React sets them in order, and an image
                // created in the browser is requested as its `src` is set
                loading={"lazy"}
                sizes={HERO_SIZES}
                srcSet={HERO_SRCSET}
                src={HERO_IMAGE}
                alt={""}
                style={{
                  aspectRatio: "1762/1403",
                }}
              />
            </Box>
          </Collapse>
        </Box>
        <VStack
          alignItems={["center", "start", "start"]}
          spacing={[0, 8, 8]}
          maxW={"100%"}
          // lets the column stay inside the row while the fallback font makes
          // the one-line intro wider than the room next to Goldy
          minW={{ xl: 0 }}
        >
          <Collapse
            unmountOnExit={false}
            in={showPage}
            startingHeight={0.01}
            animateOpacity
            onAnimationComplete={revealHero}
            transition={{
              exit: { duration: searchDurations.exit },
              enter: { duration: searchDurations.enter },
            }}
          >
            <Heading
              as={"h1"}
              fontSize={["50px", "55px", "90px"]}
              paddingTop={[0, 10, "calc(50vh - 185px)"]}
              textAlign={["center", "left", "left"]}
              className={HERO_CLASS}
            >
              Gopher Grades!
            </Heading>
            <Text
              maxW={["100%", "50%", "100%"]}
              style={{
                color: "black",
              }}
              textAlign={["center", "left", "left"]}
              py={[8, 10, 2]}
              fontWeight={300}
              // one line from xl up in Inter; the wider fallback font must not
              // wrap it, or the search box drops a line until Inter arrives
              whiteSpace={{ xl: "nowrap" }}
              className={HERO_CLASS}
            >
              View all the past grades for classes taken at the University of
              Minnesota, Twin Cities.
            </Text>
          </Collapse>
          <Box
            pt={[0, 5, 2]}
            pb={[5, 0, 0]}
            maxW={"calc(100vw - 50px)"}
            width={"100%"}
          >
            <SearchBar
              inputRef={inputRef}
              value={search}
              onChange={handleChange}
            />
          </Box>
          <Collapse in={showPage} animateOpacity>
            <Box className={HERO_CLASS}>
              <ChromeExtensionBanner />
            </Box>
          </Collapse>
        </VStack>
      </Flex>
      <SearchResults
        search={search}
        searchResults={searchResults}
        onRetry={() => handleChange(search)}
        titleAs={"h2"}
        pageShown={[showPage, setShowPage]}
        openAtOnce={heroHidden}
      />
      <Box pb={[200, 250, 100]} />
    </PageLayout>
  );
};

export default Home;
