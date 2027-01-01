import React from "react";
import {
  Box,
  Grid,
  Heading,
  Link as ChakraLink,
  Tag,
  Text,
} from "@chakra-ui/react";
import NextLink from "next/link";
import { count } from "../lib/count.mjs";
import { termToName } from "../lib/letterTo";

// "Fall 2025 · 6 students", "Fall 2025 · 12 students in 2 sections"
const termLabel = ({ term, sections, students }) =>
  `${termToName(term)} · ${count(students, "student")}${
    sections > 1 ? ` in ${sections} sections` : ""
  }`;

const HEADINGS = {
  sections: "Sections with fewer than 10 students",
  onlySections: "No grades for this class",
  classes: "Classes with no released grades",
};

const NOTES = {
  sections:
    "The University does not release grades for sections this small, so there is no grade breakdown, only who taught them and when.",
  onlySections:
    "This class has only run in sections with fewer than 10 students. The University does not release grades for sections this small, so there is no grade breakdown, only who taught it and when.",
  classes:
    "Taught only in sections with fewer than 10 students. The University does not release grades for sections this small, so there is no grade breakdown, only when each class ran.",
};

// Class titles are longer than names, so they take half the row.
const NAME_COLUMN = {
  sections: "14rem",
  onlySections: "14rem",
  classes: "minmax(0, 1fr)",
};

// `instructors` are the people who taught a class, or on an instructor's page
// the classes they taught. `variant` says which: "onlySections" is for a class
// that never ran in a larger section, where the list is all its page has, and
// "classes" for an instructor's classes.
const SmallSections = ({ instructors, variant = "sections" }) => (
  <Box as={"section"} width={"full"}>
    <Heading as={"h2"} fontSize={"lg"}>
      {HEADINGS[variant]}
    </Heading>
    <Text fontSize={"sm"} color={"gray.600"} mt={1} mb={3}>
      {NOTES[variant]}
    </Text>
    <Box
      as={"ul"}
      listStyleType={"none"}
      background={"rgba(255,255,255,0.35)"}
      boxShadow={"0px 0px 4px rgba(111, 19, 29, 0.1)"}
      borderRadius={8}
      px={5}
      py={1}
    >
      {instructors.map(({ id, name, href, terms }) => (
        // One layout for every row: the name in its own column and the terms
        // beside it in columns shared by every row, however many lines they
        // take. On a phone the terms go under the name.
        <Grid
          as={"li"}
          key={id}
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
            <Text fontWeight={"bold"}>{name}</Text>
          )}
          <Grid
            gap={2}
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
  </Box>
);

export default SmallSections;
