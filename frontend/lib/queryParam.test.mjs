import assert from "node:assert/strict";
import { test } from "node:test";
import { firstQueryValue } from "./queryParam.mjs";

test("a repeated query parameter resolves to its first value", () => {
  const repeated = ["Kauffman", "all"];
  assert.equal(firstQueryValue(repeated).toLowerCase(), "kauffman");
});

test("a single query parameter is returned unchanged", () => {
  assert.equal(firstQueryValue("Kauffman"), "Kauffman");
});

test("a missing query parameter stays undefined", () => {
  assert.equal(firstQueryValue(undefined), undefined);
});
