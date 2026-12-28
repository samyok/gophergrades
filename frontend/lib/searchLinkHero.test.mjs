import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  HERO_IMAGE,
  preloadHero,
  searchLinkScript,
} from "./searchLinkHero.mjs";

// Runs the script as the browser would for `url`.
const load = (url) => {
  const { pathname, search } = new URL(url, "https://umn.lol");
  const attributes = new Set();
  const headLinks = [];
  const document = {
    documentElement: { setAttribute: (name) => attributes.add(name) },
    createElement: (tagName) => ({ tagName }),
    head: { appendChild: (element) => headLinks.push(element) },
  };
  runInNewContext(searchLinkScript, {
    location: { pathname, search },
    document,
    URLSearchParams,
  });
  return { hidesHero: attributes.has("data-search-link"), headLinks };
};

const hidesHero = (url) => load(url).hidesHero;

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

test("only a home page that shows its hero preloads the hero image", () => {
  const preload = {
    tagName: "link",
    rel: "preload",
    as: "image",
    fetchPriority: "high",
    href: HERO_IMAGE,
  };
  assert.deepEqual(load("/").headLinks, [preload]);
  assert.deepEqual(load("/?q=%20").headLinks, [preload]);
  assert.deepEqual(load("/?q=csci").headLinks, []);
  assert.deepEqual(load("/class/CSCI1133").headLinks, []);
});

test("arriving from another page requests the hero image unless it arrives on a search", (t) => {
  const requested = [];
  globalThis.Image = function Image() {
    Object.defineProperty(this, "src", {
      set: (url) => {
        requested.push(url);
      },
    });
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.Image;
  });
  const arrive = (search) => {
    requested.length = 0;
    globalThis.window = { location: { search } };
    preloadHero();
    return [...requested];
  };

  assert.deepEqual(arrive(""), [HERO_IMAGE]);
  assert.deepEqual(arrive("?q=%20"), [HERO_IMAGE]);
  assert.deepEqual(arrive("?q=csci"), []);
});
