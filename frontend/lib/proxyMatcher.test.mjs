import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const {
  getMiddlewareMatchers,
} = require("next/dist/build/analysis/get-page-static-info");
const {
  getMiddlewareRouteMatcher,
} = require("next/dist/shared/lib/router/utils/middleware-route-matcher");

// `proxy.js` imports `next/server`, which `node --test` cannot resolve, so the
// patterns are read from its source and compiled the way Next.js compiles them.
const source = readFileSync(new URL("../proxy.js", import.meta.url), "utf8");
const patterns = [
  ...source.match(/matcher: \[([^]*?)\n {2}\]/)[1].matchAll(/"(.*)"/g),
].map(([, pattern]) => pattern);
const matches = getMiddlewareRouteMatcher(
  getMiddlewareMatchers(patterns, { basePath: "" })
);
const runsProxy = (pathname) => matches(pathname, { headers: {} }, {});

test("the proxy runs on every canonicalized route", () => {
  [
    "/class/CSCI1133",
    "/dept/PUBH",
    "/inst/1000/some-slug",
    "/api/class/CSCI1133",
    "/api/dept/PUBH",
    "/api/prof/1000",
    "/api/image/class/CSCI1133",
    "/api/search",
    "/api/contributors",
    "/api/report",
    "/sitemap.xml",
    "/_next/data/build-id/class/CSCI1133.json",
  ].forEach((pathname) => assert.equal(runsProxy(pathname), true, pathname));
});

test("the proxy runs on the dynamic routes in any letter case", () => {
  [
    "/Class/csci1133",
    "/DEPT/pubh",
    "/Inst/04357",
    "/Api/class/CSCI1133",
    "/api/Dept/PUBH",
    "/API/PROF/1000",
    "/Api/Image/class/CSCI1133",
  ].forEach((pathname) => assert.equal(runsProxy(pathname), true, pathname));
});

test("the proxy runs on every API path, served by a route file or not", () => {
  [
    "/api/%E0",
    "/api/nope/%E0",
    "/api/searching",
    "/Api/Search",
    "/API/report",
    "/api/other/CSCI1133",
  ].forEach((pathname) => assert.equal(runsProxy(pathname), true, pathname));
});

test("the proxy stays off every other path", () => {
  [
    "/",
    "/classy",
    "/apiary",
    "/about",
    "/Sitemap.XML",
    "/sitemapXxml",
    "/images/hero.png",
    "/_next/static/chunks/main.js",
  ].forEach((pathname) => assert.equal(runsProxy(pathname), false, pathname));
});
