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

// The key Next gave this history entry the last time the page was loaded. It
// has to be read while this module loads: Next gives the entry a new key as
// soon as its router starts.
export const entryKeyBeforeLoad = globalThis.history?.state?.key;
// Whether the entry on screen is still the one the page was loaded for: no
// Back or Forward since, and no entry added (a full history stops growing, so
// the address is compared too).
const loaded = {
  length: globalThis.history?.length,
  href: globalThis.location?.href,
  left: false,
};
globalThis.addEventListener?.("popstate", () => {
  loaded.left = true;
});
/** The key the entry on screen had before this page load, if it had one. */
export const keyBeforeLoadHere = () => {
  loaded.left ||=
    globalThis.history.length !== loaded.length ||
    globalThis.location.href !== loaded.href;
  return loaded.left ? undefined : entryKeyBeforeLoad;
};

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
 * the page is left and applied in the same way, from the key the entry had
 * before the load.
 *
 * @param win the browser window
 * @param routerEvents the `events` of the Next router
 * @param keyBeforeLoad the key of the entry before this page load, if any
 * @returns a function that stops restoring
 */
export function restoreScrollOnHistoryNavigation(
  win,
  routerEvents,
  keyBeforeLoad = entryKeyBeforeLoad
) {
  const { history } = win;
  // Next gives every history entry it creates a key.
  const entryKey = () => history.state?.key;
  let shownKey = entryKey();
  let poppedKey = null;
  // The position being applied, while the page may still be too short for it.
  let pending = null;

  const save = () => {
    if (!shownKey) return;
    try {
      win.sessionStorage.setItem(
        storageKey(shownKey),
        JSON.stringify(pending ?? { x: win.scrollX, y: win.scrollY })
      );
    } catch {
      // Without storage the page opens where the browser puts it.
    }
  };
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
    // is still too short for it, and how tall the page was then.
    const root = win.document.documentElement;
    let applied;
    let appliedHeight;
    const scroll = () => {
      win.scrollTo(position.x, position.y);
      applied = { x: win.scrollX, y: win.scrollY };
      appliedHeight = root.scrollHeight;
    };
    // A scroll that ends anywhere else was not made here: it is the reader's,
    // unless the page has changed height since. A page that gets too short
    // for where it is scrolled to is moved up to its end, and that scroll can
    // be announced before the observer is told, which then scrolls again.
    const onScroll = () => {
      const moved =
        Math.abs(win.scrollX - applied.x) > 1 ||
        Math.abs(win.scrollY - applied.y) > 1;
      if (moved && root.scrollHeight === appliedHeight) stopApplying();
    };
    // A keyboard shortcut, as for a reload, is not the reader moving the page.
    const onReaderEvent = (event) => {
      const isShortcut =
        event?.ctrlKey || event?.metaKey || event?.key === "F5";
      if (!isShortcut) stopApplying();
    };
    scroll();
    pending = position;
    const observer = new win.ResizeObserver(scroll);
    stopApplying = () => {
      observer.disconnect();
      win.removeEventListener("scroll", onScroll);
      READER_EVENTS.forEach((type) =>
        win.removeEventListener(type, onReaderEvent)
      );
      stopApplying = () => {};
      pending = null;
    };
    observer.observe(root);
    win.addEventListener("scroll", onScroll, { passive: true });
    READER_EVENTS.forEach((type) =>
      win.addEventListener(type, onReaderEvent, { passive: true })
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

  // A page left before it reached its place is short of it, and that is where
  // the browser would put it on the next load: that load is restored here.
  const onPageHide = () => {
    save();
    const short =
      pending &&
      (Math.abs(win.scrollX - pending.x) > 1 ||
        Math.abs(win.scrollY - pending.y) > 1);
    history.scrollRestoration = short ? "manual" : "auto";
  };

  const positionBeforeLoad = saved(keyBeforeLoad);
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
