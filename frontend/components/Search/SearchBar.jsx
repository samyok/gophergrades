import React from "react";
import {
  Input,
  InputGroup,
  InputLeftElement,
  useMediaQuery,
} from "@chakra-ui/react";
import { Search2Icon } from "@chakra-ui/icons";
import { hideInPrint } from "../../lib/printStyles.mjs";

const DEFAULT_PLACEHOLDER = "Search by Class, Instructor, or Department";
// Short enough to fit the search box on a 320px wide screen.
const MOBILE_PLACEHOLDER = "Class, Instructor, or Dept";

const SearchBar = ({ value, onChange, placeholder }) => {
  const [isMobile] = useMediaQuery("(max-width: 550px)");
  const defaultPlaceholder = isMobile
    ? MOBILE_PLACEHOLDER
    : DEFAULT_PLACEHOLDER;
  // The name keeps the words on screen, so voice control can target the box.
  const defaultLabel = isMobile
    ? `Search by ${MOBILE_PLACEHOLDER}`
    : DEFAULT_PLACEHOLDER;

  return (
    // A typed search stays on paper as the heading of its results.
    <InputGroup sx={value ? undefined : hideInPrint}>
      <InputLeftElement pointerEvents={"none"}>
        <Search2Icon color={"black"} />
      </InputLeftElement>
      <Input
        type={"text"}
        aria-label={placeholder ?? defaultLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onChange(e.currentTarget.value);
          }
        }}
        placeholder={placeholder ?? defaultPlaceholder}
        background={"rgba(255,255,255,0.3)"}
        boxShadow={"0px 0px 20px rgba(111, 19, 29, 0.1)"}
        style={{
          borderRadius: "9px",
          border: "none",
        }}
        _hover={{
          background: "rgba(255,255,255,0.7)",
          boxShadow: "0px 0px 20px rgba(111, 19, 29, 0.1)",
        }}
        _focus={{
          boxShadow: "0px 0px 20px rgba(111, 19, 29, 0.35)",
          background: "rgba(255,255,255,0.9)",
        }}
      />
    </InputGroup>
  );
};
export default SearchBar;
