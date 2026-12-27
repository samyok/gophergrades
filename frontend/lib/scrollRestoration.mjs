const storageKey = (entryKey) => `scroll:${entryKey}`;
// The reader acting on the page or resizing the window: from then on the place
// to keep is the one the browser shows them.
const READER_EVENTS = [
  "wheel",
  "touchmove",
  "keydown",
  "pointerdown",
  "resize",
];

/**
 * Puts a page back where it was scrolled to when Back or Forward returns to
 * it, or when it is loaded again (reload, returning from another site).
 *
 * The browser restores the position as soon as the history entry changes, but
 * a page with getServerSideProps is only rendered once its data has arrived:
 * the position is clamped to the page still on screen, and Next then scrolls
 * to the top when it renders the new one. So the position of each history
 * entry is remembered here and applied after the render. A page that loads
 * part of itself after rendering (search results) is too short at first: the
 * position is applied again whenever the page changes height, until the
 * reader scrolls, acts on the page, resizes the window or leaves.
 *
 * On a page load the browser restores the position itself, clamped the same
 * way to a page that is still too short, so the position is remembered when
 * the page is left and applied in the same way. Next gives the entry a new
 * key on every load: this one is remembered under the browser's own key for
 * the entry, and left to the browser alone where it has none.
 *
 * @param win the browser window
 * @param routerEvents the `events` of the Next router
 * @returns a function that stops restoring
 */
export function restoreScrollOnHistoryNavigation(win, routerEvents) {
  // Next gives every history entry it creates a key.
  const entryKey = () => win.history.state?.key;
  const loadKey = () => {
    const key = win.navigation?.currentEntry?.key;
    return key && `load:${key}`;
  };
  let shownKey = entryKey();
  let poppedKey = null;

  const saveAs = (key) => {
    if (!key) return;
    try {
      win.sessionStorage.setItem(
        storageKey(key),
        JSON.stringify({ x: win.scrollX, y: win.scrollY })
      );
    } catch {
      // Without storage the page opens where the browser puts it.
    }
  };
  const save = () => saveAs(shownKey);
  const saved = (key) => {
    try {
      return key && JSON.parse(win.sessionStorage.getItem(storageKey(key)));
    } catch {
      return null;
    }
  };

  let stopApplying = () => {};
  const apply = (position) => {
    // Where the page ended up, which is short of the position on a page that
    // is still too short for it.
    let applied;
    const scroll = () => {
      win.scrollTo(position.x, position.y);
      applied = { x: win.scrollX, y: win.scrollY };
    };
    // A page that gets too short for where it is scrolled to is moved up to
    // its end, and that scroll can be announced before the observer is told.
    const root = win.document.documentElement;
    const shrunk = () =>
      Math.abs(win.scrollX - applied.x) <= 1 &&
      win.scrollY < applied.y &&
      win.scrollY >= root.scrollHeight - root.clientHeight - 1;
    // A scroll that ends anywhere else was not made here: the reader's.
    const onScroll = () => {
      const moved =
        Math.abs(win.scrollX - applied.x) > 1 ||
        Math.abs(win.scrollY - applied.y) > 1;
      if (moved && !shrunk()) stopApplying();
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
    observer.observe(root);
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
  const onRouteChangeComplete = () => {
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

  const onPageHide = () => saveAs(loadKey());

  const positionBeforeLoad = saved(loadKey());
  if (positionBeforeLoad) apply(positionBeforeLoad);

  win.addEventListener("popstate", onPopState);
  win.addEventListener("pagehide", onPageHide);
  routerEvents.on("routeChangeStart", onRouteChangeStart);
  routerEvents.on("routeChangeComplete", onRouteChangeComplete);
  routerEvents.on("hashChangeComplete", onHashChangeComplete);
  return () => {
    stopApplying();
    win.removeEventListener("popstate", onPopState);
    win.removeEventListener("pagehide", onPageHide);
    routerEvents.off("routeChangeStart", onRouteChangeStart);
    routerEvents.off("routeChangeComplete", onRouteChangeComplete);
    routerEvents.off("hashChangeComplete", onHashChangeComplete);
  };
}
