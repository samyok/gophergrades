import {
  Badge,
  Box,
  chakra,
  Collapse,
  Flex,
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
import React, { useMemo, useState } from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  InfoOutlineIcon,
  StarIcon,
} from "@chakra-ui/icons";
import Stats from "./Stats";
import Card, { CARD_PADDING_X } from "./Card";
import HydrateWhenVisible from "./HydrateWhenVisible";
import { letterToColor, RMPToColor, termToName } from "../lib/letterTo";
import { count } from "../lib/count.mjs";
import { byAverageGPA, byHighestGPA } from "../lib/sortDistributions.mjs";
import {
  COVID_NOTE,
  hasCovidNote,
  isKeyboardFocus,
} from "../lib/covidNote.mjs";
import { useTappedNote } from "../lib/useTappedNote";
import { disabledPages } from "../lib/config";
import { hasTermRows } from "../lib/termRows.mjs";
import { gradeSummary, hasAverage } from "../lib/gradeSummary.mjs";

const sortingFunctions = {
  NONE: (array) => array,
  AVERAGE_GPA: (array) => array.sort(byAverageGPA),
  HIGHEST_GPA: (array) => array.sort(byHighestGPA),
};

const newestFirst = (a, b) => (a.term < b.term ? 1 : -1);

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

const SingleDistribution = ({
  dist,
  isMobile,
  isStatic,
  isTerm = false,
  isInsideFocusableCard = false,
  isParentCardFocused = false,
}) => {
  const { isOpen, onToggle } = useDisclosure();
  const covidNote = useDisclosure();
  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false);
  // A hovering pen has already opened the note, so its tap takes the note over
  // from the hover and a second tap can close it.
  const tappedNote = useTappedNote({ onTap: covidNote.onClose });
  // `dist.terms` belongs to the page props, so it is sorted as a copy.
  const terms = useMemo(
    () => (dist.terms ? [...dist.terms].sort(newestFirst) : []),
    [dist.terms]
  );
  const title = dist.title ?? "Unknown";
  let { subtitle } = dist;
  if (!subtitle && dist.terms?.length > 1) {
    const startTerm = termToName(terms[terms.length - 1].term);
    const endTerm = termToName(terms[0].term);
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
  // A tap focuses an icon that takes focus, which opens its note. An icon
  // inside a card that takes focus opens its note on the tap itself.
  const iconTapProps = isIconFocusable ? {} : tappedNote.iconProps;

  // A card link would otherwise be named by everything in it, both charts'
  // text alternatives included. The title and the grade summary name it; the
  // rest stays inside the link to be read through.
  const isNamedLink = isFocusableCard && !isStatic && !dist.hideTitle;
  const linkName = isNamedLink
    ? `${title} ${gradeSummary(dist).label}`
    : undefined;

  // The summary heading is too large to share a phone-width row with a chart,
  // so there the text takes the whole row and the charts wrap underneath.
  // Static (embedded) summaries show no heading.
  const hasTitle = !dist.hideTitle && !(isStatic && dist.isSummary);
  const hasWideHeading = dist.isSummary && isMobile && !isStatic;

  return (
    <Box pos={"relative"} width={"full"}>
      <Card
        key={dist.distribution_id}
        isSummary={dist.isSummary}
        href={href}
        isStatic={isStatic}
        style={isTerm && isMobile ? flatTermStyle : undefined}
        aria-label={linkName}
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
            {hasTitle && (
              <Text
                // An embedded card is a button, which cannot hold a heading.
                as={isStatic ? "p" : "h2"}
                fontSize={dist.isSummary ? "3xl" : "lg"}
                fontWeight={"bold"}
              >
                {title}
              </Text>
            )}
            {subtitle && (
              <Text fontSize={"xs"} fontWeight={"200"}>
                {subtitle}
              </Text>
            )}
            {/* Phone cards are too narrow for every pill on one line, so whole
                pills move to a second row instead of breaking their text. */}
            <Flex
              pt={hasTitle || subtitle ? 3 : 0}
              gap={2}
              wrap={"wrap"}
              align={"center"}
            >
              {dist.rating && (
                <Tooltip label={"Rate My Professors rating"} hasArrow>
                  <Tag
                    size={"sm"}
                    variant={"outline"}
                    textAlign={"center"}
                    colorScheme={RMPToColor(dist.rating)}
                    color={`${RMPToColor(dist.rating)}.700`}
                    role={"img"}
                    aria-label={`Rate My Professors rating ${dist.rating.toFixed(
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

              {hasAverage(dist) && (
                <Tag
                  size={"sm"}
                  textAlign={"center"}
                  colorScheme={letterToColor(dist.averageGradeLetter)}
                  py={1}
                  whiteSpace={"nowrap"}
                >
                  {dist.averageGradeLetter} Average ({dist.averageGPA})
                </Tag>
              )}
              {/* The COVID note stays beside the last pill, so the icon never
                  sits on a row of its own. */}
              <HStack flexShrink={0}>
                <Tag
                  size={"sm"}
                  textAlign={"center"}
                  colorScheme={letterToColor(dist.mostStudents)}
                  py={1}
                  whiteSpace={"nowrap"}
                >
                  Most Common: {dist.mostStudents} ({dist.mostStudentsShare})
                </Tag>
                {showCOVIDTag && (
                  <Tooltip
                    label={COVID_NOTE}
                    hasArrow
                    isOpen={
                      covidNote.isOpen ||
                      tappedNote.isOpen ||
                      hasKeyboardFocus ||
                      isParentCardFocused
                    }
                    onOpen={covidNote.onOpen}
                    onClose={covidNote.onClose}
                  >
                    <Tag
                      {...iconTapProps}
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
            </Flex>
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
              {hasAverage(dist) && dist.Component}
            </HStack>
          </VStack>
        </HStack>
        {hasTermRows(dist, isStatic) && (
          <Collapse
            in={isOpen}
            animateOpacity
            unmountOnExit
            style={isMobile ? flatTermsCollapseStyle : undefined}
          >
            <VStack
              spacing={3}
              px={isMobile ? `${CARD_PADDING_X}px` : 2}
              pt={3}
              pb={2}
            >
              {terms.map((term) => (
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
      {hasTermRows(dist, isStatic) && (
        <IconButton
          pos={"absolute"}
          size={"xs"}
          // Phone titles often wrap, so there the chevron sits beside the
          // title's first line instead of the subtitle below it.
          top={isMobile ? "13.5px" : "35.5px"}
          left={"1px"}
          aria-label={`Show terms for ${title}`}
          aria-expanded={isOpen}
          variant={"ghost"}
          colorScheme={"blackAlpha"}
          rounded={"full"}
          onClick={onToggle}
          // Keeps the 24px chevron but gives touch a 34x44px target. It does
          // not grow right, where it would take taps meant for the card link.
          _before={
            isMobile
              ? { content: '""', pos: "absolute", inset: "-10px 0 -10px -10px" }
              : undefined
          }
          // Forced colors paints Chakra's transparent resting outline, a
          // circle that covers the start of the line beside the chevron.
          sx={{
            "@media (forced-colors: active)": {
              "&:not(:focus-visible)": { outlineWidth: 0 },
            },
          }}
        >
          {isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
        </IconButton>
      )}
    </Box>
  );
};

// Stands in for a card that is far from the viewport: the same frame and
// link, with the details a compact card gives (so browser find still reaches
// them) but without the tags and charts that make a card costly to draw.
const CardPlaceholder = ({ dist }) => (
  <Card href={dist.href}>
    <h2 style={{ fontSize: "var(--chakra-fontSizes-lg)", fontWeight: "bold" }}>
      {dist.title}
    </h2>
    <div style={{ fontSize: "var(--chakra-fontSizes-xs)" }}>
      {gradeSummary(dist).label} · {count(dist.students, "student")}
    </div>
  </Card>
);
// How tall most cards are, for a card that has not been drawn yet.
const LIKELY_CARD_HEIGHT = { desktop: 111, mobile: 190 };

// ShowMore reads `dist` from these to draw the ones it keeps compact.
const ListCard = ({ id, dist, isMobile }) => {
  // The link is what keeps a placeholder reachable by keyboard, so a card
  // that is not a link gets none.
  const isLink = Boolean(dist.href) && !disabledPages.includes(dist.href);
  return (
    <HydrateWhenVisible
      id={id}
      placeholder={isLink ? <CardPlaceholder dist={dist} /> : undefined}
      likelyHeight={LIKELY_CARD_HEIGHT[isMobile ? "mobile" : "desktop"]}
    >
      <SingleDistribution dist={dist} isMobile={isMobile} />
    </HydrateWhenVisible>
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
  ).map((dist) => {
    const key = dist.id ?? dist.title;
    // The summary card heads the page and an embed shows only a few cards:
    // they are in view from the start, so there is nothing to defer.
    return dist.isSummary || isStatic ? (
      <SingleDistribution
        key={key}
        dist={dist}
        isMobile={isMobile}
        isStatic={isStatic}
      />
    ) : (
      <ListCard key={key} id={key} dist={dist} isMobile={isMobile} />
    );
  });
