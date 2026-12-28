import assert from "node:assert/strict";
import { test } from "node:test";
import { searchInHash, withSearchQuery } from "./searchHistory.mjs";

const HOME = "https://umn.lol/";
const CLASS = "https://umn.lol/class/CSCI4061";

const searchInAddress = (href, search) =>
  new URL(withSearchQuery(href, search), HOME).searchParams.get("q");

["csci 4061", "C++", "R&B", "C#", "100%", "A%2B"].forEach((search) => {
  test(`the address carries the search "${search}" unchanged`, () => {
    assert.equal(searchInAddress(HOME, search), search);
  });

  test(`a page's hash carries the search "${search}" unchanged`, () => {
    assert.equal(searchInHash(withSearchQuery(CLASS, search)), search);
  });
});

test("a new search replaces the one already in the address", () => {
  assert.equal(withSearchQuery(`${HOME}?q=csci`, "math"), "/?q=math");
  assert.equal(
    withSearchQuery(`${CLASS}#q=csci`, "math"),
    "/class/CSCI4061#q=math"
  );
});

test("clearing the search removes it from the address", () => {
  assert.equal(withSearchQuery(`${HOME}?q=csci`, ""), "/");
  assert.equal(withSearchQuery(`${CLASS}#q=csci`, ""), "/class/CSCI4061");
});

test("pages other than home keep the search out of the query string", () => {
  ["/class/CSCI4061", "/dept/CSCI", "/inst/7810"].forEach((path) => {
    assert.equal(
      withSearchQuery(`https://umn.lol${path}`, "kauffman"),
      `${path}#q=kauffman`
    );
  });
});

test("the rest of the address is kept", () => {
  assert.equal(
    withSearchQuery("https://umn.lol/?ref=ext#grades", "kauffman"),
    "/?ref=ext&q=kauffman#grades"
  );
  assert.equal(
    withSearchQuery(`${CLASS}?static=all`, "kauffman"),
    "/class/CSCI4061?static=all#q=kauffman"
  );
});

test("a page without a search in its hash has none", () => {
  assert.equal(searchInHash("/class/CSCI4061"), "");
  assert.equal(searchInHash("/class/CSCI4061#grades"), "");
  assert.equal(searchInHash("/class/CSCI4061?q=csci"), "");
});
