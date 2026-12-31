import assert from "node:assert/strict";
import test from "node:test";
import { sendVisit } from "./analytics.mjs";

const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    clear: () => items.clear(),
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

test("a page inside a frame, as the extension embeds it, sends nothing", () => {
  const win = browser();
  win.self = win;
  win.top = {};
  sendVisit("page_view", {}, win, true);
  assert.deepEqual(win.requests, []);
});

test("a session left idle for half an hour is not continued", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(29 * 60 * 1000);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(31 * 60 * 1000);
  sendVisit("page_view", {}, win, true);

  const [first, soon, later] = win.requests.map(({ body }) => body.session);
  assert.equal(soon, first);
  assert.notEqual(later, first);
  const visitors = win.requests.map(({ body }) => body.visitor);
  assert.deepEqual(visitors, [visitors[0], visitors[0], visitors[0]]);
});

test("a browser that refuses storage is still counted, as one visitor", () => {
  const win = browser();
  Object.defineProperty(win, "localStorage", {
    get: () => {
      throw new Error("SecurityError");
    },
  });
  sendVisit("page_view", {}, win, true);
  sendVisit("search", { search_term: "csci 1133" }, win, true);

  const [view, search] = win.requests.map(({ body }) => body);
  assert.match(view.visitor, /^\d+\.\d+$/);
  assert.equal(search.visitor, view.visitor);
  assert.equal(search.session, view.session);
});

test("storage that stops taking writes does not cut a session short", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  sendVisit("page_view", {}, win, true);
  const refuse = () => {
    throw new Error("QuotaExceededError");
  };
  win.localStorage.setItem = refuse;
  win.sessionStorage.setItem = refuse;
  t.mock.timers.tick(20 * 60 * 1000);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(20 * 60 * 1000);
  sendVisit("page_view", {}, win, true);

  const [first, , third] = win.requests.map(({ body }) => body);
  assert.equal(third.visitor, first.visitor);
  assert.equal(third.session, first.session);
});

test("clearing site data starts a new visitor without leaving the page", () => {
  const win = browser();
  sendVisit("page_view", {}, win, true);
  win.localStorage.clear();
  win.sessionStorage.clear();
  sendVisit("page_view", {}, win, true);

  const [first, second] = win.requests.map(({ body }) => body);
  assert.notEqual(second.visitor, first.visitor);
});

test("two tabs of one browser settle on one visitor", () => {
  const first = browser();
  const second = { ...browser(), localStorage: first.localStorage };
  sendVisit("page_view", {}, first, true);
  sendVisit("page_view", {}, second, true);
  sendVisit("search", { search_term: "csci 1133" }, first, true);

  assert.equal(second.requests[0].body.visitor, first.requests[1].body.visitor);
});
