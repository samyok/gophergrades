import {
  Badge,
  Box,
  chakra,
  Collapse,
  Hide,
  HStack,
  IconButton,
  Show,
  Tag,
  Text,
  Tooltip,
  useDisclosure,
  VStack,
} from "@chakra-ui/react";
import React from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  InfoOutlineIcon,
  StarIcon,
} from "@chakra-ui/icons";
import Stats from "./Stats";
import Card, { CARD_PADDING_X } from "./Card";
import { letterToColor, RMPToColor, termToName } from "../lib/letterTo";
import { byAverageGPA } from "../lib/sortDistributions.mjs";

const sortingFunctions = {
  NONE: (array) => array,
  AVERAGE_GPA: (array) => array.sort(byAverageGPA),
  RECENCY: (a, b) => (a.term < b.term ? 1 : -1),
};

// Phone cards are too narrow to inset a second card around the charts, so
// per-term rows sit flush inside their parent, separated by a hairline.
// Collapse clips its content, so there it spans the parent's padding to give
// the term charts the same room as the parent's own.
const flatTermsCollapseStyle = { margin: `0 -${CARD_PADDING_X}px` };
const flatTermStyle = {
  padding: "12px 0 0",
  background: "none",
  boxShadow: "none",
  borderRadius: 0,
  borderTop: "1px solid rgba(111, 19, 29, 0.1)",
};

const SingleDistribution = ({ dist, isMobile, isStatic, isTerm = false }) => {
  const { isOpen, onToggle } = useDisclosure();
  const title = dist.title ?? "Unknown";
  let { subtitle } = dist;
  if (!subtitle && dist.terms?.length > 1) {
    const sortedTerms = dist.terms.sort((a, b) => (a.term < b.term ? -1 : 1));
    const startTerm = termToName(sortedTerms[0].term);
    const endTerm = termToName(sortedTerms[sortedTerms.length - 1].term);
    subtitle = `${dist.terms.length} terms from ${startTerm} to ${endTerm}`;
  } else if (!subtitle && dist.terms?.length === 1) {
    subtitle = termToName(dist.term);
  }

  let showCOVIDTag = false;

  if (!dist.terms || dist.terms.length === 1) {
    showCOVIDTag = dist.term > 1200 && dist.term <= 1215;
  }

  return (
    <Box pos={"relative"} width={"full"}>
      <Card
        key={dist.distribution_id}
        isSummary={dist.isSummary}
        href={isStatic ? "#" : dist.href}
        isStatic={isStatic}
        style={isTerm && isMobile ? flatTermStyle : undefined}
      >
        <HStack
          justify={"center"}
          align={"center"}
          width={"100%"}
          flexWrap={"wrap"}
        >
          <VStack
            align={"start"}
            flexGrow={1}
            pb={2}
            width={"50%"}
            justifyContent={"center"}
            height={"100%"}
            spacing={0}
          >
            {!dist.hideTitle && (
              <Text
                fontSize={dist.isSummary ? "3xl" : "lg"}
                fontWeight={"bold"}
              >
                {(!isStatic || !dist.isSummary) && title}
              </Text>
            )}
            {subtitle && (
              <Text fontSize={"xs"} fontWeight={"200"}>
                {subtitle}
              </Text>
            )}
            <HStack pt={3}>
              {dist.rating && (
                <Tooltip label={"RateMyProfessor rating"} hasArrow>
                  <Tag
                    size={"sm"}
                    variant={"outline"}
                    textAlign={"center"}
                    colorScheme={RMPToColor(dist.rating)}
                    py={1}
                  >
                    {dist.rating.toFixed(1)}
                    <Show breakpoint={"(min-width: 450px)"}>
                      <chakra.span pl={1} mt={-0.5}>
                        {Array.from(
                          { length: Math.round(dist.rating) },
                          (_, i) => (
                            <StarIcon key={i} />
                          )
                        )}
                      </chakra.span>
                    </Show>
                    <Hide breakpoint={"(min-width: 450px)"}>
                      <chakra.span pl={1} mt={-0.5}>
                        <StarIcon />
                      </chakra.span>
                    </Hide>
                  </Tag>
                </Tooltip>
              )}

              {dist.averageGPA > 0 && (
                <Tag
                  size={"sm"}
                  textAlign={"center"}
                  colorScheme={letterToColor(dist.averageGradeLetter)}
                  py={1}
                >
                  {dist.averageGradeLetter} Average ({dist.averageGPA})
                </Tag>
              )}
              <Tag
                size={"sm"}
                textAlign={"center"}
                colorScheme={letterToColor(dist.mostStudents)}
                py={1}
              >
                Most Common: {dist.mostStudents} ({dist.mostStudentsPercent}
                %)
              </Tag>
              {showCOVIDTag && (
                <Tooltip
                  label={
                    "Relaxed grading during COVID-19 might have affected this distribution"
                  }
                  hasArrow
                >
                  <Tag
                    size={"sm"}
                    textAlign={"center"}
                    py={1.5}
                    colorScheme={"blackAlpha"}
                    background={"transparent"}
                  >
                    <InfoOutlineIcon />
                  </Tag>
                </Tooltip>
              )}
            </HStack>
            {dist.info && (
              <Text fontSize={"sm"} color={"gray.600"} pt={2}>
                {dist.info}
              </Text>
            )}
          </VStack>

          <VStack minW={0}>
            <HStack>
              <Badge>{dist.students} students</Badge>
            </HStack>
            {/* The chart row may reach 12px into the card's 20px side padding
                before the charts shrink, which keeps them 8px from the card
                edge on narrow phones. Static (embedded) cards have no padding
                to reach into. */}
            <HStack maxW={isStatic ? "100%" : "calc(100% + 24px)"}>
              {dist.BarChart}
              {dist.averageGPA > 0 && dist.Component}
            </HStack>
          </VStack>
        </HStack>
        {dist.terms && dist.terms.length > 1 && (
          <Collapse
            in={isOpen}
            animateOpacity
            style={isMobile ? flatTermsCollapseStyle : undefined}
          >
            <VStack
              spacing={3}
              px={isMobile ? `${CARD_PADDING_X}px` : 2}
              pt={3}
              pb={2}
            >
              {dist.terms?.sort(sortingFunctions.RECENCY).map((term) => (
                <SingleDistribution
                  key={term.term}
                  dist={{
                    ...term,
                    ...Stats({ distribution: term, isMobile }),
                    subtitle: termToName(term.term),
                    hideTitle: true,
                  }}
                  isMobile={isMobile}
                  isStatic={isStatic}
                  isTerm
                />
              ))}
            </VStack>
          </Collapse>
        )}
      </Card>
      {!isStatic && dist.terms && dist.terms.length > 1 && (
        <IconButton
          pos={"absolute"}
          size={"xs"}
          // Phone titles often wrap, so there the chevron sits beside the
          // title's first line instead of the subtitle below it.
          top={isMobile ? "13.5px" : "35.5px"}
          left={"1px"}
          aria-label={"toggle dropdown"}
          aria-expanded={isOpen}
          variant={"ghost"}
          colorScheme={"blackAlpha"}
          rounded={"full"}
          onClick={onToggle}
          // Keeps the 24px chevron but gives touch a 34x44px target. It does
          // not grow right, where it would take taps meant for the title link.
          _before={
            isMobile
              ? { content: '""', pos: "absolute", inset: "-10px 0 -10px -10px" }
              : undefined
          }
        >
          {isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
        </IconButton>
      )}
    </Box>
  );
};

export const distributionsToCards = (
  array,
  isMobile,
  sortingFunc = "AVERAGE_GPA",
  isStatic = false
) =>
  array &&
  sortingFunctions[sortingFunc](
    array
      .filter((dist) => dist.title)
      .map((distribution) => ({
        ...distribution,
        ...Stats({ distribution, isMobile }),
      }))
  ).map((dist) => (
    <SingleDistribution
      key={dist.id ?? dist.title}
      dist={dist}
      isMobile={isMobile}
      isStatic={isStatic}
    />
  ));
