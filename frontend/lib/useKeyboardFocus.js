import { useRef, useState } from "react";

// Whether a text box was focused from the keyboard. The browser's
// :focus-visible cannot tell: on a text box it also matches a click or a tap.
export default function useKeyboardFocus() {
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const pointerDown = useRef(false);
  // Leaving the window blurs the box and coming back focuses it again; that
  // round trip keeps the answer it had.
  const windowLeft = useRef(false);

  return {
    keyboardFocus,
    focusProps: {
      onPointerDown: () => {
        pointerDown.current = true;
      },
      onFocus: () => {
        if (!windowLeft.current) setKeyboardFocus(!pointerDown.current);
        windowLeft.current = false;
        pointerDown.current = false;
      },
      onBlur: (event) => {
        pointerDown.current = false;
        windowLeft.current = document.activeElement === event.currentTarget;
        if (!windowLeft.current) setKeyboardFocus(false);
      },
    },
  };
}
