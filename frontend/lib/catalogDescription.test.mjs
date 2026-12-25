import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogDescription } from "./catalogDescription.mjs";

const PREREQ = "prereq: Doctoral student, adviser and DGS consent";

test("a placeholder line is dropped and the prereq paragraph kept", () => {
  [
    "TBD",
    "tbd",
    "To be determined",
    "(No description)",
    "(no description)",
    "No description available. ",
    "Not published in catalog.",
  ].forEach((placeholder) => {
    assert.equal(catalogDescription(`${placeholder}\n\n${PREREQ}`), PREREQ);
  });
});

test("a description that is only a placeholder is empty", () => {
  [
    "TBD",
    "tbd",
    "To be determined",
    "(No description)",
    "Not published in catalog.",
    "",
    null,
    undefined,
  ].forEach((placeholder) => {
    assert.equal(catalogDescription(placeholder), "");
  });
});

test("a real description that starts with similar words is kept", () => {
  [
    "TBD by the instructor each term.",
    "To be determined by respective instructors.\n\nprereq: 5211",
    "Topics to be determined.",
    "No description of the field is complete without fieldwork.",
    "Not published in catalog. Contact the department for details.",
    "Tbd.",
  ].forEach((description) => {
    assert.equal(catalogDescription(description), description);
  });
});

test("a parenthesised placeholder is dropped from the start of a line", () => {
  assert.equal(catalogDescription(`(No description) ${PREREQ}`), PREREQ);
});

test("a placeholder below the first line is kept", () => {
  [
    `Topics vary.\nTBD\n\n${PREREQ}`,
    `Topics vary.\n(No description)\n\n${PREREQ}`,
    "Topics vary (no description) each term.",
  ].forEach((description) => {
    assert.equal(catalogDescription(description), description);
  });
});

test("a real description is only trimmed", () => {
  assert.equal(
    catalogDescription("  Intro to circuits.\n\nprereq: 2011\n"),
    "Intro to circuits.\n\nprereq: 2011"
  );
});
