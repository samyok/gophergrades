import React from "react";
import {
  Box,
  Flex,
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

const SmallSections = ({ instructors }) => (
  <Box as={"section"} width={"full"}>
    <Heading as={"h2"} fontSize={"lg"}>
      Sections with fewer than 10 students
    </Heading>
    <Text fontSize={"sm"} color={"gray.600"} mt={1} mb={3}>
      The University does not release grades for sections this small, so there
      is no grade breakdown, only who taught them and when.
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
        <Flex
          as={"li"}
          key={id}
          py={2.5}
          columnGap={4}
          rowGap={1.5}
          wrap={"wrap"}
          align={"center"}
          justify={"space-between"}
          borderTop={"1px solid rgba(73, 8, 15, 0.1)"}
          _first={{ borderTop: "none" }}
        >
          {href ? (
            // Underlined, to tell it from an instructor without a page.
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
          {/* On a phone the terms always start their own line, so every row
              reads the same whether or not they would fit beside the name. */}
          <Flex
            gap={2}
            wrap={"wrap"}
            width={{ base: "full", md: "auto" }}
            justify={{ md: "flex-end" }}
          >
            {terms.map((term) => (
              <Tag key={term.term} size={"sm"} py={1} whiteSpace={"nowrap"}>
                {termLabel(term)}
              </Tag>
            ))}
          </Flex>
        </Flex>
      ))}
    </Box>
  </Box>
);

export default SmallSections;
