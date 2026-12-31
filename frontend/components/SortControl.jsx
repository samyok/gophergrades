import { Box, Flex, Text, visuallyHiddenStyle } from "@chakra-ui/react";
import React, { useId } from "react";
import { focusRing } from "../lib/focusRing.mjs";
import { hideInPrint } from "../lib/printStyles.mjs";
import { tapTarget } from "../lib/tapTarget.mjs";

// The options are 28px tall inside a 32px track; the extra area stays inside
// the 16px gaps to the divider above and the list below.
const optionTapTarget = tapTarget({ above: 8, below: 8 });

const groupStyles = {
  ...hideInPrint,
  display: "flex",
  flexWrap: "wrap",
  maxWidth: "100%",
  columnGap: 0.5,
  // Stacked options sit far enough apart that neither one's touch area
  // reaches the other.
  rowGap: 2,
  padding: 0.5,
  borderRadius: "lg",
  background: "rgba(111, 19, 29, 0.06)",
  "& > label": { ...optionTapTarget, flex: "1 1 auto", cursor: "pointer" },
  "& input": visuallyHiddenStyle,
  "& span": {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 7,
    px: 3,
    borderRadius: "md",
    fontSize: "sm",
    fontWeight: "semibold",
    color: "gray.600",
    textAlign: "center",
    transition: "background 0.15s, color 0.15s",
  },
  "& > label:hover span": { color: "gray.800" },
  "& input:checked + span": {
    background: "white",
    color: "gray.800",
    boxShadow: "0px 0px 4px rgba(111, 19, 29, 0.175)",
  },
  "& input:focus-visible + span": focusRing,
};

/**
 * Chooses the order of the list below it: `label` says what is listed, and
 * `options` are the `{ value, label }` orders to pick one of.
 */
export default function SortControl({ label, options, value, onChange }) {
  const id = useId();
  return (
    <Flex
      width={"100%"}
      wrap={"wrap"}
      align={"center"}
      justify={"space-between"}
      gap={2}
    >
      <Text fontSize={"sm"} color={"gray.600"}>
        {label}
      </Text>
      <Box role={"radiogroup"} aria-label={"Sort by"} sx={groupStyles}>
        {options.map((option) => (
          <label key={option.value} htmlFor={`${id}-${option.value}`}>
            <input
              id={`${id}-${option.value}`}
              type={"radio"}
              name={id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </Box>
    </Flex>
  );
}
