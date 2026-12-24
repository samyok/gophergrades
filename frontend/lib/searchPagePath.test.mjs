import assert from "node:assert/strict";
import { ServerResponse, IncomingMessage } from "node:http";
import { test } from "node:test";
import { searchPagePath } from "./searchPagePath.mjs";

const searchedText = (text) =>
  new URL(searchPagePath(text), "http://localhost").searchParams.get("q");

["日本", "a&b=c", "C++", "a#b", "100%", "CSCI 9999"].forEach((text) => {
  test(`the search page receives "${text}" unchanged`, () => {
    assert.equal(searchedText(text), text);
  });

  test(`"${text}" is accepted as a Location header`, () => {
    const res = new ServerResponse(new IncomingMessage());
    assert.doesNotThrow(() => res.setHeader("Location", searchPagePath(text)));
  });
});
