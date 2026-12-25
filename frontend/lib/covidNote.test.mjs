import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COVID_NOTE,
  covidNoteIconProps,
  hasCovidNote,
  isKeyboardFocus,
} from "./covidNote.mjs";

test("the COVID note covers single terms from Spring 2020 to Spring 2021", () => {
  assert.equal(hasCovidNote({ term: 1199 }), false);
  assert.equal(hasCovidNote({ term: 1203 }), true);
  assert.equal(hasCovidNote({ term: 1213 }), true);
  assert.equal(hasCovidNote({ term: 1219 }), false);
  assert.equal(hasCovidNote({ term: 1203, terms: [{ term: 1203 }] }), true);
  assert.equal(
    hasCovidNote({ term: 1203, terms: [{ term: 1203 }, { term: 1209 }] }),
    false
  );
});

// The icon is the only place the note appears, so without a name a screen
// reader meets an unnamed image and never reads the note.
test("the COVID icon is an image named with the note", () => {
  assert.deepEqual(covidNoteIconProps, {
    role: "img",
    "aria-label": COVID_NOTE,
  });
  assert.equal(
    COVID_NOTE,
    "Relaxed grading during COVID-19 might have affected this distribution"
  );
});

const focusEvent = ({ focusVisible, onCard = true }) => {
  const card = {
    matches: (selector) => selector === ":focus-visible" && focusVisible,
  };
  return {
    currentTarget: card,
    target: onCard ? card : { matches: () => true },
  };
};

test("the note opens when the card itself takes keyboard focus", () => {
  assert.equal(isKeyboardFocus(focusEvent({ focusVisible: true })), true);
});

test("the note stays closed when a mouse click focuses the card", () => {
  assert.equal(isKeyboardFocus(focusEvent({ focusVisible: false })), false);
});

test("the note stays closed when focus lands on a control inside the card", () => {
  assert.equal(
    isKeyboardFocus(focusEvent({ focusVisible: true, onCard: false })),
    false
  );
});
