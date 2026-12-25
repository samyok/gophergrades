import assert from "node:assert/strict";
import { test } from "node:test";
import { hasTermRows } from "./termRows.mjs";

const oneTerm = { terms: [{ term: 1229 }] };
const fourTerms = {
  terms: [{ term: 1229 }, { term: 1233 }, { term: 1239 }, { term: 1243 }],
};

test("a card with more than one term has a row per term", () => {
  assert.equal(hasTermRows(fourTerms, false), true);
});

test("a card with one term or none has no term rows", () => {
  assert.equal(hasTermRows(oneTerm, false), false);
  assert.equal(hasTermRows({}, false), false);
});

// A static (embedded) card is one button and cannot be expanded, so term rows
// would be buttons nested in a button that nothing can ever show.
test("a static card has no term rows", () => {
  assert.equal(hasTermRows(fourTerms, true), false);
});
