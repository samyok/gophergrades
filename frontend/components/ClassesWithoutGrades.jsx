import React from "react";
import { Box, Heading, Text } from "@chakra-ui/react";
import Link from "next/link";
import { count } from "../lib/count.mjs";
import { focusRing } from "../lib/focusRing.mjs";

// A large department has over a hundred of these, so they are plain elements
// styled once from their list instead of a Chakra component each.
const listStyles = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(21rem, 100%), 1fr))",
  gap: 2,
  listStyleType: "none",
  "& a": {
    display: "flex",
    alignItems: "baseline",
    columnGap: 3,
    height: "100%",
    padding: "10px 20px",
    borderRadius: 8,
    fontSize: "sm",
    background: "rgba(255,255,255,0.35)",
    boxShadow: "0px 0px 4px rgba(111, 19, 29, 0.1)",
  },
  "& a:hover": {
    background: "rgba(255,255,255,0.25)",
    boxShadow: "0px 0px 4px rgba(111, 19, 29, 0.175)",
  },
  "& a:focus-visible": focusRing,
  "& b": { flexShrink: 0 },
  "& span": { minWidth: 0, overflowWrap: "anywhere", color: "gray.700" },
};

/**
 * A department's classes that have pages but no grades, as links to those
 * pages: `classes` are `{ course_num, class_desc }` rows of `deptAbbr`.
 */
export default function ClassesWithoutGrades({ deptAbbr, classes }) {
  const isOne = classes.length === 1;
  return (
    <Box as={"section"} width={"full"}>
      <Heading as={"h2"} fontSize={"lg"}>
        {count(classes.length, "class", "classes")} without grades
      </Heading>
      <Text fontSize={"sm"} color={"gray.600"} mt={1} mb={3}>
        {isOne ? "This class has" : "These classes have"} only run in sections
        with fewer than 10 students. The University does not release grades for
        sections this small, so {isOne ? "its page lists" : "their pages list"}{" "}
        only who taught {isOne ? "it" : "them"} and when.
      </Text>
      {/* Safari drops list semantics from lists styled without markers. */}
      <Box as={"ul"} role={"list"} sx={listStyles}>
        {classes.map(({ course_num: courseNum, class_desc: classDesc }) => (
          <li key={courseNum}>
            <Link href={`/class/${deptAbbr}${courseNum}`} prefetch={false}>
              <b>
                {deptAbbr} {courseNum}
              </b>
              <span>{classDesc}</span>
            </Link>
          </li>
        ))}
      </Box>
    </Box>
  );
}
