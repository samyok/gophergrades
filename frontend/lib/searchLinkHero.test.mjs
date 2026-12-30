import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  HERO_IMAGE,
  HERO_SIZES,
  HERO_SRCSET,
  preloadHero,
  searchLinkScript,
} from "./searchLinkHero.mjs";

// Runs the script as the browser would for `url`.
// `preloadTakesCandidates` is false for Safari before 17.2, whose preload
// link has no `imageSrcset`.
const load = (url, { preloadTakesCandidates = true } = {}) => {
  const { pathname, search } = new URL(url, "https://umn.lol");
  const attributes = new Set();
  const headLinks = [];
  const images = [];
  const document = {
    documentElement: { setAttribute: (name) => attributes.add(name) },
    createElement: (tagName) =>
      preloadTakesCandidates
        ? { tagName, imageSrcset: "", imageSizes: "" }
        : { tagName },
    head: { appendChild: (element) => headLinks.push(element) },
  };
  function Image() {
    Object.defineProperty(this, "src", {
      set: (src) => {
        images.push({ sizes: this.sizes, srcset: this.srcset, src });
      },
    });
  }
  runInNewContext(searchLinkScript, {
    location: { pathname, search },
    document,
    Image,
    URLSearchParams,
  });
  return { hidesHero: attributes.has("data-search-link"), headLinks, images };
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
    imageSrcset: HERO_SRCSET,
    imageSizes: HERO_SIZES,
  };
  assert.deepEqual(load("/").headLinks, [preload]);
  assert.deepEqual(load("/?q=%20").headLinks, [preload]);
  assert.deepEqual(load("/?q=csci").headLinks, []);
  assert.deepEqual(load("/class/CSCI1133").headLinks, []);
});

test("a browser whose preload takes no candidates asks through an image", () => {
  const oldSafari = { preloadTakesCandidates: false };
  // the candidates are set before `src`, which starts the request
  const hero = { sizes: HERO_SIZES, srcset: HERO_SRCSET, src: HERO_IMAGE };
  assert.deepEqual(load("/", oldSafari).images, [hero]);
  assert.deepEqual(load("/", oldSafari).headLinks, []);
  assert.deepEqual(load("/?q=csci", oldSafari).images, []);
  assert.deepEqual(load("/").images, []);
});

test("arriving from another page requests the hero image unless it arrives on a search", (t) => {
  const requested = [];
  globalThis.Image = function Image() {
    Object.defineProperty(this, "src", {
      set: (src) => {
        requested.push({ sizes: this.sizes, srcset: this.srcset, src });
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

  // the candidates are set before `src`, which starts the request
  const hero = { sizes: HERO_SIZES, srcset: HERO_SRCSET, src: HERO_IMAGE };
  assert.deepEqual(arrive(""), [hero]);
  assert.deepEqual(arrive("?q=%20"), [hero]);
  assert.deepEqual(arrive("?q=csci"), []);
});

test("every hero candidate is a file the site serves", () => {
  HERO_SRCSET.split(", ").forEach((candidate) => {
    const [url] = candidate.split(" ");
    assert.ok(existsSync(`public${url}`), url);
  });
});
