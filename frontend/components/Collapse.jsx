import React from "react";
import {
  Collapse as ChakraCollapse,
  usePrefersReducedMotion,
} from "@chakra-ui/react";

const instant = { enter: { duration: 0 }, exit: { duration: 0 } };

// Chakra's Collapse, opening and closing at once for visitors whose system
// asks for reduced motion (Chakra's own animates height regardless).
export default function Collapse({ transition, ...props }) {
  const reduceMotion = usePrefersReducedMotion();
  return (
    <ChakraCollapse
      {...props}
      transition={reduceMotion ? instant : transition}
    />
  );
}
