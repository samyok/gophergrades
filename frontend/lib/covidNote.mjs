export const COVID_NOTE =
  "Relaxed grading during COVID-19 might have affected this distribution";

// Spring 2020 (1203) to Spring 2021 (1213), on cards for a single term.
export const hasCovidNote = (dist) =>
  (!dist.terms || dist.terms.length === 1) &&
  dist.term > 1200 &&
  dist.term <= 1215;

export const covidNoteIconProps = { role: "img", "aria-label": COVID_NOTE };

// True when the card itself took focus from the keyboard, not from a click.
export const isKeyboardFocus = (event) =>
  event.target === event.currentTarget &&
  event.target.matches(":focus-visible");
