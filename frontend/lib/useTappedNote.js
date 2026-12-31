import { useDisclosure, useOutsideClick } from "@chakra-ui/react";
import { useRef } from "react";
import { isTouchPointer, toggleNoteOnTap } from "./covidNote.mjs";

// Opens the note of an info icon that takes no focus, so a tap would otherwise
// show nothing and follow any link around it. Tapping the icon again or
// anywhere else closes it; a mouse click still follows the link.
// `onTap` runs on every tap the hook handles.
export const useTappedNote = ({ onTap } = {}) => {
  const { isOpen, onClose, onToggle } = useDisclosure();
  const ref = useRef(null);
  const isTouchPress = useRef(false);
  useOutsideClick({ ref, handler: onClose, enabled: isOpen });

  return {
    isOpen,
    iconProps: {
      ref,
      onPointerDown: (event) => {
        isTouchPress.current = isTouchPointer(event);
      },
      onClick: (event) =>
        toggleNoteOnTap(event, isTouchPress.current, () => {
          onTap?.();
          onToggle();
        }),
    },
  };
};
