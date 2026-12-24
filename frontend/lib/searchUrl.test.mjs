import assert from "node:assert/strict";
import { test } from "node:test";
import { getSearchUrl } from "./searchUrl.js";

const receivedQuery = (text) =>
  new URL(getSearchUrl(text), "http://localhost").searchParams.get("q");

["C++", "R&B", "C#", "100%", "A%2B", "intro to c++ & c#", "CSCI 1113"].forEach(
  (text) => {
    test(`the search API receives "${text}" unchanged`, () => {
      assert.equal(receivedQuery(text), text);
    });
  }
);
