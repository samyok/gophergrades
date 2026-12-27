import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { restoreScrollOnHistoryNavigation } from "./scrollRestoration.mjs";

// A browser tab on a Next page: a history of keyed entries, and a router that
// scrolls to the top once the page of an entry has rendered, as Next does.
const openTab = () => {
  const entries = [{ key: "entry0", height: 14000 }];
  const stored = new Map();
  const win = new EventEmitter();
  let index = 0;
  Object.assign(win, {
    addEventListener: win.on,
    removeEventListener: win.off,
    history: {
      get state() {
        return { key: entries[index].key };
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
      win.scrollY = y;
    },
  });
  const routerEvents = new EventEmitter();
  const render = () => {
    win.scrollTo(0, 0);
    routerEvents.emit("routeChangeComplete");
  };
  const stop = restoreScrollOnHistoryNavigation(win, routerEvents);

  return {
    win,
    stop,
    follow(height) {
      routerEvents.emit("routeChangeStart");
      entries.splice(index + 1, Infinity, {
        key: `entry${entries.length}`,
        height,
      });
      index += 1;
      render();
    },
    traverse(delta) {
      const shownHeight = entries[index].height;
      index += delta;
      win.emit("popstate");
      // The browser restores against the page still on screen.
      win.scrollTo(0, Math.min(win.scrollY, shownHeight));
      routerEvents.emit("routeChangeStart");
      render();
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

test("nothing is restored once stopped", () => {
  const tab = openTab();
  tab.win.scrollTo(0, 3000);
  tab.follow(2000);
  tab.stop();

  tab.traverse(-1);

  assert.equal(tab.win.scrollY, 0);
});
