const storageKey = (entryKey) => `scroll:${entryKey}`;
const USER_SCROLL_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"];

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
 * position is applied again as the page grows, until it is reached or the
 * reader scrolls. Page loads (reload, returning from another site) are left to
 * the browser.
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
    const scroll = () => {
      win.scrollTo(position.x, position.y);
      return position.y - win.scrollY < 1;
    };
    if (scroll()) return;
    const observer = new win.ResizeObserver(() => {
      if (scroll()) stopApplying();
    });
    stopApplying = () => {
      observer.disconnect();
      USER_SCROLL_EVENTS.forEach((type) =>
        win.removeEventListener(type, stopApplying)
      );
      stopApplying = () => {};
    };
    observer.observe(win.document.documentElement);
    USER_SCROLL_EVENTS.forEach((type) =>
      win.addEventListener(type, stopApplying, { passive: true })
    );
  };

  // The position has to be read before the browser moves the page being left.
  const onPopState = () => {
    stopApplying();
    save();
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
