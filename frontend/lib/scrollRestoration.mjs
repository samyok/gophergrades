const storageKey = (entryKey) => `scroll:${entryKey}`;
// The reader acting on the page or resizing the window: from then on the place
// to keep is the one the browser shows them. A press is how a drag of the
// scrollbar starts.
const READER_EVENTS = [
  "wheel",
  "touchmove",
  "keydown",
  "pointerdown",
  "resize",
];

/**
 * Puts a page back where it was scrolled to when Back or Forward returns to
 * it without a page load.
 *
 * The browser restores the position as soon as the history entry changes, but
 * a page with getServerSideProps is only rendered once its data has arrived:
 * the position is clamped to the page still on screen, and Next then scrolls
 * to the top when it renders the new one. So the position of each history
 * entry is remembered here and applied after the render. A page that loads
 * part of itself after rendering (search results) is too short at first: the
 * position is applied again whenever the page changes height, until the
 * reader scrolls, acts on the page, resizes the window or leaves. Page loads (reload, returning from
 * another site) are left to the browser.
 *
 * @param win the browser window
 * @param routerEvents the `events` of the Next router
 * @returns a function that stops restoring
 */
export function restoreScrollOnHistoryNavigation(win, routerEvents) {
  // Next gives every history entry it creates a key.
  const entryKey = () => win.history.state?.key;
  let shownKey = entryKey();
  let poppedKey = null;

  const save = () => {
    if (!shownKey) return;
    try {
      win.sessionStorage.setItem(
        storageKey(shownKey),
        JSON.stringify({ x: win.scrollX, y: win.scrollY })
      );
    } catch {
      // Without storage the page opens at the top, as it did before.
    }
  };
  const saved = (key) => {
    try {
      return JSON.parse(win.sessionStorage.getItem(storageKey(key)));
    } catch {
      return null;
    }
  };

  let stopApplying = () => {};
  const apply = (position) => {
    // Where the page ended up, which is short of the position on a page that
    // is still too short for it.
    let applied;
    const pageHeight = () => win.document.documentElement.scrollHeight;
    const scroll = () => {
      win.scrollTo(position.x, position.y);
      applied = { x: win.scrollX, y: win.scrollY, height: pageHeight() };
    };
    // A scroll that ends anywhere else was not made here. On a page of the
    // same height it is the reader's. On one that changed height it is the
    // browser keeping what was on screen in view, reported before the resize
    // observer when a script measured the page first.
    const onScroll = () => {
      const moved =
        Math.abs(win.scrollX - applied.x) > 1 ||
        Math.abs(win.scrollY - applied.y) > 1;
      if (!moved) return;
      if (pageHeight() === applied.height) stopApplying();
      else scroll();
    };
    scroll();
    const observer = new win.ResizeObserver(scroll);
    stopApplying = () => {
      observer.disconnect();
      win.removeEventListener("scroll", onScroll);
      READER_EVENTS.forEach((type) =>
        win.removeEventListener(type, stopApplying)
      );
      stopApplying = () => {};
    };
    observer.observe(win.document.documentElement);
    win.addEventListener("scroll", onScroll, { passive: true });
    READER_EVENTS.forEach((type) =>
      win.addEventListener(type, stopApplying, { passive: true })
    );
  };

  // The position has to be read before the browser moves the page being left,
  // which it does on the first Back or Forward away from it.
  const onPopState = () => {
    stopApplying();
    if (poppedKey === null) save();
    poppedKey = entryKey() ?? null;
  };
  const onRouteChangeStart = () => {
    stopApplying();
    if (poppedKey === null) save();
  };
  // Next still renders a page the reader left before it rendered (Back right
  // after a click), and reports it complete: it is not the page of the
  // current entry, whose address Next keeps in the entry.
  const onRouteChangeComplete = (url) => {
    if (url !== win.history.state?.as) return;
    shownKey = entryKey();
    const position =
      poppedKey !== null && poppedKey === shownKey && saved(shownKey);
    poppedKey = null;
    if (position) apply(position);
  };
  // Back or Forward within one page: the browser's own restore is right.
  const onHashChangeComplete = () => {
    stopApplying();
    shownKey = entryKey();
    poppedKey = null;
  };

  win.addEventListener("popstate", onPopState);
  routerEvents.on("routeChangeStart", onRouteChangeStart);
  routerEvents.on("routeChangeComplete", onRouteChangeComplete);
  routerEvents.on("hashChangeComplete", onHashChangeComplete);
  return () => {
    stopApplying();
    win.removeEventListener("popstate", onPopState);
    routerEvents.off("routeChangeStart", onRouteChangeStart);
    routerEvents.off("routeChangeComplete", onRouteChangeComplete);
    routerEvents.off("hashChangeComplete", onHashChangeComplete);
  };
}
