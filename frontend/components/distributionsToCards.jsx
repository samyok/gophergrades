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
import React, { useState } from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  InfoOutlineIcon,
  StarIcon,
} from "@chakra-ui/icons";
import Stats from "./Stats";
import Card from "./Card";
import { letterToColor, RMPToColor, termToName } from "../lib/letterTo";
import { count } from "../lib/count.mjs";
import { byAverageGPA } from "../lib/sortDistributions.mjs";
import {
  COVID_NOTE,
  hasCovidNote,
  isKeyboardFocus,
} from "../lib/covidNote.mjs";
import { disabledPages } from "../lib/config";
import { hasTermRows } from "../lib/termRows.mjs";

const sortingFunctions = {
  NONE: (array) => array,
  AVERAGE_GPA: (array) => array.sort(byAverageGPA),
  RECENCY: (a, b) => (a.term < b.term ? 1 : -1),
};

const SingleDistribution = ({
  dist,
  isMobile,
  isStatic,
  isInsideFocusableCard = false,
  isParentCardFocused = false,
}) => {
  const { isOpen, onToggle } = useDisclosure();
  const covidNote = useDisclosure();
  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false);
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

  const showCOVIDTag = hasCovidNote(dist);

  // A card takes focus when Card renders it as a link or button. The COVID
  // note of a card that takes focus opens with it; so do the notes of the term
  // rows it shows, which cannot take focus inside it. Where nothing around the
  // icon takes focus, the icon does.
  const href = isStatic ? "#" : dist.href;
  const isFocusableCard = Boolean(href) && !disabledPages.includes(href);
  const isIconFocusable = !isFocusableCard && !isInsideFocusableCard;

  // The summary heading is too large to share a phone-width row with a chart,
  // so there the text takes the whole row and the charts wrap underneath.
  // Static (embedded) summaries show no heading.
  const hasWideHeading = dist.isSummary && isMobile && !isStatic;

  return (
    <Box pos={"relative"} width={"full"}>
      <Card
        key={dist.distribution_id}
        isSummary={dist.isSummary}
        href={href}
        isStatic={isStatic}
        onFocus={(event) => setHasKeyboardFocus(isKeyboardFocus(event))}
        onBlur={() => setHasKeyboardFocus(false)}
        onKeyDown={(event) =>
          event.key === "Escape" && setHasKeyboardFocus(false)
        }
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
            width={hasWideHeading ? "100%" : "50%"}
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
                    color={`${RMPToColor(dist.rating)}.700`}
                    role={"img"}
                    aria-label={`RateMyProfessor rating ${dist.rating.toFixed(
                      1
                    )} out of 5`}
                    py={1}
                    flexShrink={0}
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
                  label={COVID_NOTE}
                  hasArrow
                  isOpen={
                    covidNote.isOpen || hasKeyboardFocus || isParentCardFocused
                  }
                  onOpen={covidNote.onOpen}
                  onClose={covidNote.onClose}
                >
                  <Tag
                    size={"sm"}
                    textAlign={"center"}
                    py={1.5}
                    colorScheme={"blackAlpha"}
                    background={"transparent"}
                    role={"img"}
                    aria-label={COVID_NOTE}
                    tabIndex={isIconFocusable ? 0 : undefined}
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
              <Badge>{count(dist.students, "student")}</Badge>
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
        {hasTermRows(dist, isStatic) && (
          <Collapse in={isOpen} animateOpacity unmountOnExit>
            <VStack spacing={3} p={2} pt={3}>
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
                  isInsideFocusableCard={
                    isFocusableCard || isInsideFocusableCard
                  }
                  isParentCardFocused={isOpen && hasKeyboardFocus}
                />
              ))}
            </VStack>
          </Collapse>
        )}
      </Card>
      {!isMobile && hasTermRows(dist, isStatic) && (
        <IconButton
          pos={"absolute"}
          size={"xs"}
          top={"35.5px"}
          left={"1px"}
          aria-label={"toggle dropdown"}
          variant={"ghost"}
          colorScheme={"blackAlpha"}
          rounded={"full"}
          onClick={onToggle}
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
