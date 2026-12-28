import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { searchLinkScript } from "./searchLinkHero.mjs";

// Runs the script as the browser would for `url`; true when it hid the hero.
const hidesHero = (url) => {
  const { pathname, search } = new URL(url, "https://umn.lol");
  const attributes = new Set();
  const document = {
    documentElement: { setAttribute: (name) => attributes.add(name) },
  };
  runInNewContext(searchLinkScript, {
    location: { pathname, search },
    document,
    URLSearchParams,
  });
  return attributes.has("data-search-link");
};

test("a link to a home page search hides the hero before paint", () => {
  assert.equal(hidesHero("/?q=intro"), true);
  assert.equal(hidesHero("/?utm_source=x&q=csci+1133"), true);
});

test("the plain home page keeps its hero", () => {
  assert.equal(hidesHero("/"), false);
  assert.equal(hidesHero("/?utm_source=x"), false);
});

test("a blank search keeps the hero, as useSearch treats it as no search", () => {
  assert.equal(hidesHero("/?q="), false);
  assert.equal(hidesHero("/?q=%20%20"), false);
  assert.equal(hidesHero("/?q=&q=intro"), false);
});

test("other pages are left alone: their search lives in the hash", () => {
  assert.equal(hidesHero("/class/CSCI1133?q=intro"), false);
  assert.equal(hidesHero("/extension?q=intro"), false);
});
