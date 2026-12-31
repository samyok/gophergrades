import assert from "node:assert/strict";
import test from "node:test";
import { sendVisit } from "./analytics.mjs";

const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
};

const browser = (navigator = {}) => {
  const requests = [];
  return {
    requests,
    navigator: { userAgent: "Mozilla/5.0 Chrome/156.0", ...navigator },
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
    location: { href: "https://umn.lol/?q=csci+1133" },
    document: { referrer: "https://www.google.com/" },
    fetch: (url, init) => {
      requests.push({ url, body: JSON.parse(init.body) });
      return Promise.resolve();
    },
  };
};

test("a search is sent to this site with the same visitor and session", () => {
  const win = browser();
  sendVisit("page_view", {}, win, true);
  sendVisit("search", { search_term: "csci 1133" }, win, true);

  const [view, search] = win.requests;
  assert.equal(search.url, "/api/visit");
  assert.match(view.body.visitor, /^\d+\.\d+$/);
  assert.match(view.body.session, /^\d+$/);
  assert.deepEqual(search.body, {
    name: "search",
    visitor: view.body.visitor,
    session: view.body.session,
    location: "https://umn.lol/?q=csci+1133",
    referrer: "https://www.google.com/",
    search_term: "csci 1133",
  });
});

test("nothing is sent where no property is set, or by automated browsers", () => {
  const unset = browser();
  sendVisit("page_view", {}, unset, false);
  assert.deepEqual(unset.requests, []);

  const driven = browser({ webdriver: true });
  sendVisit("page_view", {}, driven, true);
  assert.deepEqual(driven.requests, []);

  const crawler = browser({ userAgent: "Mozilla/5.0 (compatible; Googlebot)" });
  sendVisit("page_view", {}, crawler, true);
  assert.deepEqual(crawler.requests, []);
});

test("a browser that refuses storage goes uncounted without an error", () => {
  const win = browser();
  win.localStorage.getItem = () => {
    throw new Error("SecurityError");
  };
  assert.doesNotThrow(() => sendVisit("page_view", {}, win, true));
  assert.deepEqual(win.requests, []);
});
