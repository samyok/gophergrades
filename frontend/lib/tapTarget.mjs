// Extends a small control's touch area to 44px tall without moving or
// restyling it. Mouse users keep the visible box as the hover area.
export const tapTarget = ({ above, below }) => ({
  position: "relative",
  "@media (pointer: coarse)": {
    "&::after": {
      content: '""',
      position: "absolute",
      top: `-${above}px`,
      right: 0,
      bottom: `-${below}px`,
      left: 0,
    },
  },
});
