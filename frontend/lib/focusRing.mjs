// Chakra's own keyboard focus ring, for elements that are not Chakra controls
// and would otherwise fall back to the browser's default outline.
export const focusRing = {
  boxShadow: "outline",
  outline: "2px solid transparent",
  outlineOffset: "2px",
};

// The same ring drawn inside the element, for one whose parent clips overflow.
export const insetFocusRing = {
  ...focusRing,
  boxShadow: "inset 0 0 0 3px rgba(66, 153, 225, 0.6)",
};
