import React, { useEffect, useRef, useSyncExternalStore } from "react";
import {
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  Link as ChakraLink,
  Tag,
  Text,
} from "@chakra-ui/react";
import NextLink from "next/link";
import { count, formatNumber } from "../lib/count.mjs";
import { focusRing } from "../lib/focusRing.mjs";
import { historyEntryStore } from "../lib/historyEntryStore.mjs";
import { termToName } from "../lib/letterTo";
import { hideInPrint } from "../lib/printStyles.mjs";
import { buttonTapTarget, wrappingButton } from "./ShowMore";

// A phone shows this many rows of a longer list until asked for all.
const SHOWN_ON_PHONE = 10;

const ROW_CLASS = "small-sections-row";
const CONTROL_CLASS = "small-sections-control";

const expandedStore = historyEntryStore(false);

// "Fall 2025 · 6 students", "Fall 2025 · 12 students in 2 sections"
const termLabel = ({ term, sections, students }) =>
  `${termToName(term)} · ${count(students, "student")}${
    sections > 1 ? ` in ${sections} sections` : ""
  }`;

const HEADINGS = {
  sections: "Sections with fewer than 10 students",
  onlySections: "No grades for this class",
  classes: "Taught only in sections with fewer than 10 students",
};

const NOTES = {
  sections:
    "The University does not release grades for sections this small, so there is no grade breakdown, only who taught them and when.",
  onlySections:
    "This class has only run in sections with fewer than 10 students. The University does not release grades for sections this small, so there is no grade breakdown, only who taught it and when.",
  classes:
    "The University does not release grades for sections this small, so these classes have no grade breakdown here, only when they ran.",
};

// Class titles are longer than names, so they take half the row.
const NAME_COLUMN = {
  sections: "14rem",
  onlySections: "14rem",
  classes: "minmax(0, 1fr)",
};

// One row and several, for the count of rows a phone holds back.
const ROW_NOUNS = {
  sections: ["instructor", "instructors"],
  onlySections: ["instructor", "instructors"],
  classes: ["class", "classes"],
};

// `rows` are the people who taught a class, or on an instructor's page the
// classes they taught. `variant` says which: "onlySections" is for a class
// that never ran in a larger section, where the list is all its page has, and
// "classes" for an instructor's classes.
const SmallSections = ({ rows, variant = "sections" }) => {
  const expanded = useSyncExternalStore(
    expandedStore.subscribe,
    expandedStore.get,
    expandedStore.getOnServer
  );
  const hidden = expanded ? 0 : Math.max(rows.length - SHOWN_ON_PHONE, 0);
  const listRef = useRef(null);
  const wasPressedRef = useRef(false);

  // keep keyboard focus in reading order: move it from the button that was
  // just pressed to the name of the first row it revealed
  useEffect(() => {
    if (!wasPressedRef.current) return;
    wasPressedRef.current = false;
    listRef.current
      .querySelector(`li:nth-child(${SHOWN_ON_PHONE + 1}) > :first-child`)
      ?.focus({ preventScroll: true });
  }, [expanded]);

  const showAll = () => {
    wasPressedRef.current = true;
    expandedStore.set(true);
  };

  return (
    <Box as={"section"} width={"full"}>
      <Heading as={"h2"} fontSize={"lg"}>
        {HEADINGS[variant]}
      </Heading>
      <Text fontSize={"sm"} color={"gray.600"} mt={1} mb={3}>
        {NOTES[variant]}
      </Text>
      <Box
        as={"ul"}
        ref={listRef}
        listStyleType={"none"}
        background={"rgba(255,255,255,0.35)"}
        boxShadow={"0px 0px 4px rgba(111, 19, 29, 0.1)"}
        borderRadius={8}
        px={{ base: 4, md: 5 }}
        py={1}
      >
        {rows.map(({ id, name, href, terms }, index) => (
          // One layout for every row: the name in its own column and the terms
          // beside it in columns shared by every row, however many lines they
          // take. On a phone the terms go under the name, and the rows past the
          // first few stay in the page, hidden, so every link is in its HTML.
          <Grid
            as={"li"}
            key={id}
            className={ROW_CLASS}
            display={{
              base: hidden > 0 && index >= SHOWN_ON_PHONE ? "none" : "grid",
              md: "grid",
            }}
            sx={{ "@media print": { display: "grid" } }}
            py={2.5}
            columnGap={4}
            rowGap={1.5}
            templateColumns={{
              base: "minmax(0, 1fr)",
              md: `${NAME_COLUMN[variant]} minmax(0, 1fr)`,
            }}
            alignItems={"start"}
            borderTop={"1px solid rgba(73, 8, 15, 0.1)"}
            _first={{ borderTop: "none" }}
          >
            {href ? (
              // Underlined, to tell it from a name without a page.
              <ChakraLink
                as={NextLink}
                href={href}
                fontWeight={"bold"}
                textDecoration={"underline"}
                textDecorationColor={"rgba(73, 8, 15, 0.35)"}
                textUnderlineOffset={"3px"}
              >
                {name}
              </ChakraLink>
            ) : (
              <Text
                fontWeight={"bold"}
                justifySelf={"start"}
                borderRadius={"sm"}
                _focusVisible={focusRing}
                tabIndex={index === SHOWN_ON_PHONE ? -1 : undefined}
              >
                {name}
              </Text>
            )}
            {/* On a phone the terms sit side by side wherever two fit. */}
            <Grid
              display={{ base: "flex", md: "grid" }}
              flexWrap={"wrap"}
              gap={{ base: 1.5, md: 2 }}
              templateColumns={"repeat(auto-fill, minmax(10.5rem, 1fr))"}
            >
              {terms.map((term) => (
                // The longer label of a term with several sections takes two
                // columns where there are two.
                <Tag
                  key={term.term}
                  size={"sm"}
                  py={1}
                  justifySelf={"start"}
                  gridColumn={{ md: term.sections > 1 ? "span 2" : "auto" }}
                >
                  {termLabel(term)}
                </Tag>
              ))}
            </Grid>
          </Grid>
        ))}
      </Box>
      {hidden > 0 && (
        // Show all needs JavaScript, so without it the whole list shows.
        <noscript>
          <style>{`.${ROW_CLASS}{display:grid!important}.${CONTROL_CLASS}{display:none!important}`}</style>
        </noscript>
      )}
      {hidden > 0 && (
        <Flex
          display={{ base: "flex", md: "none" }}
          wrap={"wrap"}
          align={"center"}
          justify={"space-between"}
          gap={2}
          pt={4}
          className={CONTROL_CLASS}
          sx={hideInPrint}
        >
          <Text fontSize={"sm"} color={"gray.600"}>
            {`${formatNumber(hidden)} more ${
              ROW_NOUNS[variant][hidden === 1 ? 0 : 1]
            }`}
          </Text>
          <Button
            size={"sm"}
            variant={"outline"}
            background={"whiteAlpha.700"}
            {...wrappingButton}
            sx={buttonTapTarget}
            onClick={showAll}
          >
            Show all
          </Button>
        </Flex>
      )}
    </Box>
  );
};

export default SmallSections;
