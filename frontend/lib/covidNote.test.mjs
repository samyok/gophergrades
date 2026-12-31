import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasCovidNote,
  isKeyboardFocus,
  isTouchPointer,
  toggleNoteOnTap,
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

const tapOnIcon = (pointerType) => {
  const calls = [];
  const click = {
    preventDefault: () => calls.push("preventDefault"),
    stopPropagation: () => calls.push("stopPropagation"),
  };
  toggleNoteOnTap(click, isTouchPointer({ pointerType }), () =>
    calls.push("toggle")
  );
  return calls;
};

test("a tap on the icon toggles the note and does not follow the card link", () => {
  const handled = ["preventDefault", "stopPropagation", "toggle"];
  assert.deepEqual(tapOnIcon("touch"), handled);
  assert.deepEqual(tapOnIcon("pen"), handled);
});

test("a mouse click on the icon still follows the card link", () => {
  assert.deepEqual(tapOnIcon("mouse"), []);
});
