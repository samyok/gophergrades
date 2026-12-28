import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { restoreScrollOnHistoryNavigation } from "./scrollRestoration.mjs";

// A browser tab on a Next page: a history of keyed entries, each holding the
// address Next stored for it, and a router that scrolls to the top once the
// page of an entry has rendered, as Next does.
// The page on screen is `shownHeight` tall and cannot be scrolled past that.
// As in a browser, a scroll event follows the scroll that caused it, after the
// resize observers have run; `resizeMeasured` is the other order, which a
// script that measures the page as it changes height brings about.
const openTab = () => {
  const entries = [{ key: "entry0", as: "/page0", height: 14000 }];
  const stored = new Map();
  const win = new EventEmitter();
  const resizeObservers = new Set();
  let index = 0;
  let shownHeight = entries[0].height;
  const resize = (height) => {
    shownHeight = height;
    win.scrollTo(win.scrollX, win.scrollY);
    resizeObservers.forEach((notify) => notify());
    win.emit("scroll");
  };
  Object.assign(win, {
    addEventListener: win.on,
    removeEventListener: win.off,
    history: {
      get state() {
        return { key: entries[index].key, as: entries[index].as };
      },
    },
    sessionStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
    scrollX: 0,
    scrollY: 0,
    scrollTo(x, y) {
      win.scrollX = x;
      win.scrollY = Math.min(y, shownHeight);
    },
    document: {
      documentElement: {
        get scrollHeight() {
          return shownHeight;
        },
      },
    },
    ResizeObserver: class {
      constructor(notify) {
        this.notify = notify;
      }

      observe() {
        resizeObservers.add(this.notify);
      }

      disconnect() {
        resizeObservers.delete(this.notify);
      }
    },
  });
  const routerEvents = new EventEmitter();
  // `height` is what the page renders with before anything it loads arrives.
  // `entry` is the page being rendered, which is not the current one when the
  // reader has moved on before it rendered.
  const render = (height, entry = entries[index]) => {
    resize(height ?? entry.height);
    win.scrollTo(0, 0);
    routerEvents.emit("routeChangeComplete", entry.as);
    win.emit("scroll");
  };
  const stop = restoreScrollOnHistoryNavigation(win, routerEvents);

  return {
    win,
    stop,
    resize,
    resizeMeasured(height) {
      shownHeight = height;
      win.emit("scroll");
      resizeObservers.forEach((notify) => notify());
    },
    // The reader scrolls the page.
    scroll(y) {
      win.scrollTo(0, y);
      win.emit("scroll");
    },
    // A link is clicked and its page has not rendered yet.
    click() {
      routerEvents.emit("routeChangeStart");
    },
    // A link is followed as far as its history entry: its page has not
    // rendered yet. Returns the function that renders it.
    push(height) {
      this.click();
      const entry = {
        key: `entry${entries.length}`,
        as: `/page${entries.length}`,
        height,
      };
      entries.splice(index + 1, Infinity, entry);
      index += 1;
      return () => render(undefined, entry);
    },
    follow(height) {
      this.push(height)();
    },
    // The entry changes and the browser restores against the page on screen.
    pop(delta) {
      index += delta;
      win.emit("popstate");
      win.scrollTo(0, 3000);
      routerEvents.emit("routeChangeStart");
    },
    render,
    traverse(delta, renderedHeight) {
      this.pop(delta);
      render(renderedHeight);
    },
  };
};

test("Back returns to where the page was scrolled to", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  assert.equal(tab.win.scrollY, 0);

  tab.traverse(-1);

  assert.equal(tab.win.scrollY, 3000);
});

test("Forward returns to where the page was scrolled to", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.win.scrollTo(0, 700);
  tab.traverse(-1);

  tab.traverse(1);

  assert.equal(tab.win.scrollY, 700);
});

test("a page reached by a link opens at the top, also after Back", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1);

  tab.follow(2000);

  assert.equal(tab.win.scrollY, 0);
});

test("Back waits for a page that loads its results after rendering", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);

  tab.traverse(-1, 400);
  assert.equal(tab.win.scrollY, 400);
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 3000);
});

test("Back keeps its place when the page grows after it was reached", () => {
  const tab = openTab();
  tab.resize(900);
  tab.win.scrollTo(0, 500);
  tab.follow(2000);
  tab.traverse(-1, 400);
  tab.resize(900);
  assert.equal(tab.win.scrollY, 500);

  // Results arriving above the part on screen push the page down.
  tab.win.scrollY = 5000;
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 500);
});

test("Back pressed twice before a page renders keeps the first position", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 1200);
  tab.follow(5000);
  tab.follow(5000);

  tab.pop(-1);
  tab.pop(-1);
  tab.render();
  assert.equal(tab.win.scrollY, 1200);
  tab.traverse(1);
  tab.traverse(1);

  assert.equal(tab.win.scrollY, 0);
});

test("Back pressed before the followed page renders returns to the position", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  const renderFollowed = tab.push(2000);

  tab.pop(-1);
  // Next still renders the page that was left, then the one gone back to.
  renderFollowed();
  tab.render();

  assert.equal(tab.win.scrollY, 3000);
});

test("a page left before it rendered is not given the position of another", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  const renderFollowed = tab.push(5000);

  tab.pop(-1);
  renderFollowed();

  assert.equal(tab.win.scrollY, 0);
});

test("a link that never rendered does not fix the position", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 1200);
  tab.click();
  tab.win.scrollTo(0, 2500);
  tab.follow(5000);

  tab.traverse(-1);

  assert.equal(tab.win.scrollY, 2500);
});

test("Back keeps its place when a script measures the page as it grows", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1, 9000);
  assert.equal(tab.win.scrollY, 3000);

  // Cards above the part on screen grow and push it down, then grow again.
  tab.win.scrollY = 4500;
  tab.resizeMeasured(14000);
  assert.equal(tab.win.scrollY, 3000);
  tab.win.scrollY = 3200;
  tab.resize(14200);

  assert.equal(tab.win.scrollY, 3000);
});

test("a reader who scrolls while the results load is left alone", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1, 400);

  tab.scroll(100);
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 100);
});

test("a reader who drags the scrollbar while the page grows is left alone", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1, 9000);

  tab.win.emit("pointerdown");
  tab.win.scrollY = 6000;
  tab.resizeMeasured(14000);

  assert.equal(tab.win.scrollY, 6000);
});

test("a reader who tries to scroll a page that cannot move is left alone", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1, 400);

  tab.win.emit("wheel");
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 400);
});

test("resizing the window leaves the place to the browser", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1);

  tab.win.emit("resize");
  // The browser keeps what was on screen in view as the layout changes.
  tab.win.scrollY = 4200;
  tab.resize(20000);

  assert.equal(tab.win.scrollY, 4200);
});

test("the scrolls of the restore and of a shrinking page do not end it", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);

  tab.traverse(-1, 900);
  tab.resize(400);
  assert.equal(tab.win.scrollY, 400);
  tab.resize(14000);
  assert.equal(tab.win.scrollY, 3000);

  tab.scroll(4000);
  tab.resize(15000);
  assert.equal(tab.win.scrollY, 4000);
});

test("a position that was never reached is dropped on the next page", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.traverse(-1, 400);

  tab.follow(400);
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 0);
});

test("nothing is restored once stopped", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.stop();

  tab.traverse(-1);

  assert.equal(tab.win.scrollY, 0);
});

test("page loads are left to the browser: Next's own scroll restoration is off", async () => {
  const { default: nextConfig } = await import("../next.config.js");
  // That option sets history.scrollRestoration to "manual", which stops the
  // browser restoring the position on a reload or a return from another site,
  // and Next itself only restores on Back and Forward within the site.
  assert.notEqual(nextConfig.experimental?.scrollRestoration, true);
});
