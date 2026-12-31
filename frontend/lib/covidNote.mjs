export const COVID_NOTE =
  "Relaxed grading during COVID-19 might have affected this distribution";

// Spring 2020 (1203) to Spring 2021 (1213), on cards for a single term.
export const hasCovidNote = (dist) =>
  (!dist.terms || dist.terms.length === 1) &&
  dist.term > 1200 &&
  dist.term <= 1215;

// True when the card itself took focus from the keyboard, not from a click.
export const isKeyboardFocus = (event) =>
  event.target === event.currentTarget &&
  event.target.matches(":focus-visible");

// Touch and pen have no hover to read the note with.
export const isTouchPointer = (event) =>
  event.pointerType === "touch" || event.pointerType === "pen";

// A tap on the icon reads the note instead of following the card around it.
export const toggleNoteOnTap = (event, isTouch, toggle) => {
  if (!isTouch) return;
  event.preventDefault();
  event.stopPropagation();
  toggle();
};
