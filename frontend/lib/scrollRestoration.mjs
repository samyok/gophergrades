const storageKey = (entryKey) => `scroll:${entryKey}`;

/**
 * Puts a page back where it was scrolled to when Back or Forward returns to
 * it without a page load.
 *
 * The browser restores the position as soon as the history entry changes, but
 * a page with getServerSideProps is only rendered once its data has arrived:
 * the position is clamped to the page still on screen, and Next then scrolls
 * to the top when it renders the new one. So the position of each history
 * entry is remembered here and applied after the render. Page loads (reload,
 * returning from another site) are left to the browser.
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

  // The position has to be read before the browser moves the page being left.
  const onPopState = () => {
    save();
    poppedKey = entryKey() ?? null;
  };
  const onRouteChangeStart = () => {
    if (poppedKey === null) save();
  };
  const onRouteChangeComplete = () => {
    shownKey = entryKey();
    const position =
      poppedKey !== null && poppedKey === shownKey && saved(shownKey);
    poppedKey = null;
    if (position) win.scrollTo(position.x, position.y);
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
    win.removeEventListener("popstate", onPopState);
    routerEvents.off("routeChangeStart", onRouteChangeStart);
    routerEvents.off("routeChangeComplete", onRouteChangeComplete);
    routerEvents.off("hashChangeComplete", onHashChangeComplete);
  };
}
