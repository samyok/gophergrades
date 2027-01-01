import assert from "node:assert/strict";
import test from "node:test";
import { sendVisit, trackEngagement } from "./analytics.mjs";

const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    clear: () => items.clear(),
  };
};

const eventTarget = () => {
  const listeners = new Map();
  return {
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type),
    dispatch: (type) => listeners.get(type)?.({ type }),
  };
};

const browser = (navigator = {}) => {
  const requests = [];
  return {
    ...eventTarget(),
    requests,
    performance: { now: () => Date.now() },
    navigator: { userAgent: "Mozilla/5.0 Chrome/156.0", ...navigator },
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
    location: { href: "https://umn.lol/?q=csci+1133" },
    document: {
      ...eventTarget(),
      title: "csci 1133 - Search | Gopher Grades",
      referrer: "https://www.google.com/",
      visibilityState: "visible",
      hasFocus: () => true,
    },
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
    title: "csci 1133 - Search | Gopher Grades",
    referrer: "https://www.google.com/",
    engagement: 0,
    search_term: "csci 1133",
  });
});

const engagements = (win) => win.requests.map(({ body }) => body.engagement);

test("a visit tells the time in focus since the visit before", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  const { document } = win;
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);

  t.mock.timers.tick(4000);
  document.visibilityState = "hidden";
  document.dispatch("visibilitychange");
  t.mock.timers.tick(60_000);
  document.visibilityState = "visible";
  document.dispatch("visibilitychange");
  t.mock.timers.tick(1000);
  win.dispatch("blur");
  t.mock.timers.tick(60_000);
  win.dispatch("focus");
  t.mock.timers.tick(500);
  sendVisit("search", { search_term: "csci 1133" }, win, true);
  t.mock.timers.tick(2000);
  sendVisit("page_view", {}, win, true);

  assert.deepEqual(
    win.requests.map(({ body }) => [body.name, body.engagement]),
    [
      ["page_view", 0],
      ["engagement", 4000],
      ["search", 1500],
      ["page_view", 2000],
    ]
  );
});

test("a page opened out of focus is timed once it is focused", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  win.document.hasFocus = () => false;
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(5000);
  win.document.hasFocus = () => true;
  win.dispatch("focus");
  t.mock.timers.tick(700);
  sendVisit("page_view", {}, win, true);

  assert.deepEqual(engagements(win), [0, 700]);
});

test("the time on a visit's last page is sent when it is left", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(3000);
  // a tab that is closed tells both
  win.dispatch("pagehide");
  win.document.visibilityState = "hidden";
  win.document.dispatch("visibilitychange");

  const [view, left] = win.requests.map(({ body }) => body);
  assert.deepEqual(left, { ...view, name: "engagement", engagement: 3000 });
  assert.equal(win.requests.length, 2);
});

test("time on a page left by a load is not told again by the page after", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const before = browser();
  trackEngagement(before, true);
  sendVisit("page_view", {}, before, true);
  t.mock.timers.tick(3000);
  before.dispatch("pagehide");

  const after = { ...browser(), sessionStorage: before.sessionStorage };
  t.mock.timers.tick(800);
  trackEngagement(after, true);
  sendVisit("page_view", {}, after, true);

  assert.deepEqual(engagements(before), [0, 3000]);
  assert.deepEqual(engagements(after), [0]);
});

test("a page hidden with no time in focus to tell sends nothing", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  win.document.hasFocus = () => false;
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(5000);
  win.document.visibilityState = "hidden";
  win.document.dispatch("visibilitychange");
  t.mock.timers.tick(5000);
  win.dispatch("pagehide");

  assert.deepEqual(engagements(win), [0]);
});

test("under a second in focus waits for the next event", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(400);
  win.dispatch("pagehide");
  win.dispatch("pageshow");
  t.mock.timers.tick(300);
  sendVisit("page_view", {}, win, true);

  assert.deepEqual(engagements(win), [0, 700]);
});

test("a page left after its session ended does not start another", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(31 * 60 * 1000);
  win.dispatch("pagehide");

  assert.deepEqual(engagements(win), [0]);
});

test("a new session starts without the time engaged in the last", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(5000);
  win.dispatch("blur");
  t.mock.timers.tick(31 * 60 * 1000);
  win.dispatch("focus");
  sendVisit("page_view", {}, win, true);

  assert.deepEqual(engagements(win), [0, 0]);
});

test("nothing is timed in a browser whose visits are not counted", () => {
  const win = browser({ webdriver: true });
  win.addEventListener = () => assert.fail("listened");
  trackEngagement(win, true)();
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

const engagedSessions = (win) =>
  win.requests.map(({ body }) => [body.name, body.engaged]);

test("a session's second page view tells it engaged, once", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  sendVisit("search", { search_term: "csci 1133" }, win, true);
  sendVisit("page_view", {}, win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(20_000);
  win.dispatch("pagehide");

  assert.deepEqual(engagedSessions(win), [
    ["page_view", undefined],
    ["search", undefined],
    ["page_view", true],
    ["page_view", undefined],
    ["engagement", undefined],
  ]);

  t.mock.timers.tick(31 * 60 * 1000);
  sendVisit("page_view", {}, win, true);
  sendVisit("page_view", {}, win, true);
  assert.deepEqual(engagedSessions(win).slice(5), [
    ["page_view", undefined],
    ["page_view", true],
  ]);
});

test("ten seconds in focus tell a session engaged with the event after", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(9500);
  sendVisit("search", { search_term: "csci 1133" }, win, true);
  // too little to tell by itself, were it not what makes ten seconds
  t.mock.timers.tick(600);
  win.dispatch("pagehide");
  win.dispatch("pageshow");
  t.mock.timers.tick(600);
  win.dispatch("pagehide");

  assert.deepEqual(
    win.requests.map(({ body }) => [body.name, body.engagement, body.engaged]),
    [
      ["page_view", 0, undefined],
      ["search", 9500, undefined],
      ["engagement", 600, true],
    ]
  );
});

test("one page left within ten seconds is not an engaged session", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const win = browser();
  trackEngagement(win, true);
  sendVisit("page_view", {}, win, true);
  t.mock.timers.tick(9000);
  win.dispatch("pagehide");

  assert.deepEqual(engagedSessions(win), [
    ["page_view", undefined],
    ["engagement", undefined],
  ]);
});
