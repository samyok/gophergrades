import React from "react";
import {
  Input,
  InputGroup,
  InputLeftElement,
  useMediaQuery,
} from "@chakra-ui/react";
import { Search2Icon } from "@chakra-ui/icons";
import { hideInPrint } from "../../lib/printStyles.mjs";
import useKeyboardFocus from "../../lib/useKeyboardFocus";

const DEFAULT_PLACEHOLDER = "Search by Class, Instructor, or Department";
// Short enough to fit the search box on a 320px wide screen.
const MOBILE_PLACEHOLDER = "Class, Instructor, or Dept";

const FOCUS_GLOW = "0px 0px 20px rgba(111, 19, 29, 0.35)";
// The site's keyboard focus ring (Chakra's "outline" shadow) over the glow.
const KEYBOARD_FOCUS_SHADOW = `var(--chakra-shadows-outline), ${FOCUS_GLOW}`;

const SearchBar = ({ value, onChange, placeholder, inputRef }) => {
  const [isMobile] = useMediaQuery("(max-width: 550px)");
  const defaultPlaceholder = isMobile
    ? MOBILE_PLACEHOLDER
    : DEFAULT_PLACEHOLDER;
  // The name keeps the words on screen, so voice control can target the box.
  const defaultLabel = isMobile
    ? `Search by ${MOBILE_PLACEHOLDER}`
    : DEFAULT_PLACEHOLDER;
  const { keyboardFocus, focusProps } = useKeyboardFocus();

  return (
    <InputGroup sx={hideInPrint}>
      <InputLeftElement pointerEvents={"none"}>
        <Search2Icon color={"black"} />
      </InputLeftElement>
      <Input
        ref={inputRef}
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
        {...focusProps}
        _focus={{
          boxShadow: keyboardFocus ? KEYBOARD_FOCUS_SHADOW : FOCUS_GLOW,
          background: "rgba(255,255,255,0.9)",
        }}
      />
    </InputGroup>
  );
};
export default SearchBar;
