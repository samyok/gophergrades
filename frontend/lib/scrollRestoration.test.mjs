import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { restoreScrollOnHistoryNavigation } from "./scrollRestoration.mjs";

// A browser tab on a Next page: a history of keyed entries, and a router that
// scrolls to the top once the page of an entry has rendered, as Next does.
// The page on screen is `shownHeight` tall and cannot be scrolled past that.
// As in a browser, a scroll event follows the scroll that caused it, after the
// resize observers have run.
const openTab = () => {
  const entries = [{ key: "entry0", height: 14000 }];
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
        return { key: entries[index].key };
      },
    },
    // The browser's own key for an entry, which a page load does not change.
    navigation: {
      get currentEntry() {
        return { key: `browser:${entries[index].key.replace(/'+$/, "")}` };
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
        clientHeight: 800,
        get scrollHeight() {
          return shownHeight + 800;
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
  const render = (height = entries[index].height) => {
    resize(height);
    win.scrollTo(0, 0);
    routerEvents.emit("routeChangeComplete");
    win.emit("scroll");
  };
  let stop = restoreScrollOnHistoryNavigation(win, routerEvents);

  return {
    win,
    stop: () => stop(),
    // The page gets shorter and the scroll that causes is announced before
    // the resize observers have run, as when a script forces a layout.
    shrinkUnobserved(height) {
      shownHeight = height;
      win.scrollTo(win.scrollX, win.scrollY);
      win.emit("scroll");
      resize(height);
    },
    // The page is loaded again (reload, or Back from another site): Next
    // gives the entry a new key, and the browser restores the position
    // against the page as it first renders.
    load(renderedHeight) {
      const { scrollY } = win;
      win.emit("pagehide");
      stop();
      entries[index] = { ...entries[index], key: `${entries[index].key}'` };
      shownHeight = renderedHeight;
      win.scrollTo(0, scrollY);
      stop = restoreScrollOnHistoryNavigation(win, routerEvents);
    },
    resize,
    // The reader scrolls the page.
    scroll(y) {
      win.scrollTo(0, y);
      win.emit("scroll");
    },
    // A link is clicked and its page has not rendered yet.
    click() {
      routerEvents.emit("routeChangeStart");
    },
    follow(height) {
      this.click();
      entries.splice(index + 1, Infinity, {
        key: `entry${entries.length}`,
        height,
      });
      index += 1;
      render();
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

test("a link that never rendered does not fix the position", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 1200);
  tab.click();
  tab.win.scrollTo(0, 2500);
  tab.follow(5000);

  tab.traverse(-1);

  assert.equal(tab.win.scrollY, 2500);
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

test("a reload returns to a place the page is not yet tall enough for", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);

  tab.load(400);
  assert.equal(tab.win.scrollY, 400);
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 3000);
});

test("a page that shrinks before the observer is told does not end the restore", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.load(900);

  tab.shrinkUnobserved(400);
  assert.equal(tab.win.scrollY, 400);
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 3000);
});

test("a reader who clicks after a reload is left alone", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.load(400);

  tab.win.emit("pointerdown");
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 400);
});

test("a reload without a browser key for the entry is left to the browser", () => {
  const tab = openTab();
  delete tab.win.navigation;
  tab.win.scrollTo(0, 3000);

  tab.load(400);
  tab.resize(14000);

  assert.equal(tab.win.scrollY, 400);
});

test("the browser restores page loads: Next's own scroll restoration is off", async () => {
  const { default: nextConfig } = await import("../next.config.js");
  // That option sets history.scrollRestoration to "manual", which stops the
  // browser restoring the position on a reload or a return from another site,
  // and Next itself only restores on Back and Forward within the site.
  assert.notEqual(nextConfig.experimental?.scrollRestoration, true);
});
