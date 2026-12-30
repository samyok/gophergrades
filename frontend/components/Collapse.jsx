import React from "react";
import { Collapse as ChakraCollapse } from "@chakra-ui/react";
import { useReducedMotion } from "framer-motion";

const instant = { enter: { duration: 0 }, exit: { duration: 0 } };

// Chakra's Collapse, opening and closing at once for visitors whose system
// asks for reduced motion (Chakra's own animates height regardless).
export default function Collapse({ transition, ...props }) {
  const reduceMotion = useReducedMotion();
  return (
    <ChakraCollapse
      {...props}
      transition={reduceMotion ? instant : transition}
    />
  );
}
