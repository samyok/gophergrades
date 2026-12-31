import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/router";

const isServer = typeof window === "undefined";
const subscribeToNothing = () => () => {};

// Hydrate a screen ahead, so a card is interactive before it scrolls into view.
const ROOT_MARGIN = "100% 0px";
// A mouse click is dispatched with the release, a tap's click up to 300ms later.
const CLICK_DELAY_MS = 350;

// How tall each card was when last drawn, so a card that is not drawn yet
// takes up the room it had and the page keeps its length and scroll position.
const drawnHeights = new Map();
const drawnHeightOf = (id) => {
  const drawn = drawnHeights.get(id);
  return drawn?.viewportWidth === window.innerWidth ? drawn.height : undefined;
};

const isNearViewport = (element) => {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > -window.innerHeight && top < 2 * window.innerHeight;
};

// Remembers the height of a card for as long as it is on the page in full
// and as the page first drew it: what a reader opens inside a card (its terms)
// is closed again when the card is redrawn, so a height from after a click in
// it would be the wrong one to come back to.
function useDrawnHeight(ref, id, isDrawn) {
  useEffect(() => {
    if (!isDrawn) return undefined;
    const element = ref.current;
    const observer = new ResizeObserver(() => {
      const { height } = element.getBoundingClientRect();
      // A hidden card (the page collapsed behind search results) has none.
      if (height > 0) {
        drawnHeights.set(id, { height, viewportWidth: window.innerWidth });
      }
    });
    observer.observe(element);
    const stopRemembering = () => observer.disconnect();
    element.addEventListener("click", stopRemembering, { capture: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("click", stopRemembering, { capture: true });
    };
  }, [ref, id, isDrawn]);
}

/**
 * A card added in the browser (a client-side navigation, Show more) has no
 * server HTML to keep. It is drawn in full only once it nears the viewport;
 * until then it shows its cheap `placeholder`, which carries the card's link,
 * as tall as the card was when last drawn, or else `likelyHeight`.
 */
function DrawWhenVisible({ id, placeholder, likelyHeight, children }) {
  const ref = useRef(null);
  const hadFocus = useRef(false);
  // A card with no placeholder has nothing to show meanwhile: it is drawn.
  const [isDrawn, setIsDrawn] = useState(!placeholder);
  const [drawnHeight] = useState(() => drawnHeightOf(id));

  useLayoutEffect(() => {
    if (!isDrawn) {
      // Before the browser paints, so a card in view never shows as its
      // placeholder.
      if (isNearViewport(ref.current)) setIsDrawn(true);
    } else if (hadFocus.current) {
      // Drawing the card replaced the placeholder that had focus.
      ref.current.querySelector("a, button")?.focus({ preventScroll: true });
    }
  }, [isDrawn]);

  useEffect(() => {
    if (isDrawn) return undefined;
    const draw = () => setIsDrawn(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) draw();
      },
      { rootMargin: ROOT_MARGIN }
    );
    observer.observe(ref.current);
    // A printed page shows every card, however far down it is.
    const drawForPrint = () => flushSync(draw);
    window.addEventListener("beforeprint", drawForPrint);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeprint", drawForPrint);
    };
  }, [isDrawn]);

  useDrawnHeight(ref, id, isDrawn);

  if (isDrawn) {
    return (
      <div ref={ref} style={{ width: "100%" }}>
        {children}
      </div>
    );
  }
  return (
    <div
      ref={ref}
      style={{
        display: "grid",
        width: "100%",
        ...(drawnHeight
          ? { height: drawnHeight, overflow: "hidden" }
          : { minHeight: likelyHeight }),
      }}
      // The keyboard can move focus to a card that is not near the viewport
      // yet. A pressed card is left alone: replacing it would lose the click.
      onFocus={(event) => {
        if (!event.target.matches(":focus-visible")) return;
        hadFocus.current = true;
        setIsDrawn(true);
      }}
    >
      {placeholder}
    </div>
  );
}

/**
 * Server-renders its children in full, but leaves that HTML untouched in the
 * browser until it nears the viewport, and only then lets React take it over.
 * A long list is complete in the page source and on screen without the
 * browser paying to hydrate rows nobody has scrolled to.
 */
function HydrateServerHtmlWhenVisible({ id, path, children }) {
  const ref = useRef(null);
  const [serverPath] = useState(path);
  const [isHydrated, setIsHydrated] = useState(isServer);

  // The kept HTML belongs to the page the server sent: a wrapper the next page
  // reuses must render that page's data, and keep rendering from then on.
  if (!isHydrated && path !== serverPath) setIsHydrated(true);

  // The kept HTML is the card in full, so its height counts from the start.
  useDrawnHeight(ref, id, true);

  useEffect(() => {
    if (isHydrated) return undefined;
    const element = ref.current;
    const indexPathOf = (target) => {
      const indexPath = [];
      for (let node = target; node !== element; node = node.parentNode) {
        indexPath.unshift(
          Array.prototype.indexOf.call(node.parentNode.children, node)
        );
      }
      return indexPath;
    };
    const nodeAt = (indexPath) =>
      indexPath.reduce((node, index) => node?.children[index], element);

    // Taking the card over replaces its nodes, so hand focus to the matching
    // new node.
    const hydrate = () => {
      const focused = document.activeElement;
      const focusedPath = element.contains(focused) && indexPathOf(focused);
      flushSync(() => setIsHydrated(true));
      if (focusedPath) nodeAt(focusedPath)?.focus({ preventScroll: true });
    };

    // A click is lost if its target is replaced between press and release, so
    // a pressed card is only taken over once the press has ended.
    let isPressed = false;
    let pressEvent;
    let isDue = false;
    let releaseTimer;
    const hydrateOnceReleased = () => {
      if (isPressed) isDue = true;
      else hydrate();
    };
    const release = () => {
      document.removeEventListener("pointerup", release);
      document.removeEventListener("pointercancel", release);
      releaseTimer = setTimeout(() => {
        isPressed = false;
        pressEvent = undefined;
        if (isDue) hydrate();
      }, CLICK_DELAY_MS);
    };
    const press = (event) => {
      clearTimeout(releaseTimer);
      isPressed = true;
      pressEvent = event;
      document.addEventListener("pointerup", release);
      document.addEventListener("pointercancel", release);
    };
    // The kept HTML has no handlers: take the card over and repeat the click
    // on the matching new node. A click that opens a link in a new tab or
    // window is left to the kept link itself.
    const replayClick = (event) => {
      const isModified =
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey;
      if (isModified && event.target.closest("a")) return;
      event.preventDefault();
      event.stopPropagation();
      const indexPath = indexPathOf(event.target);
      hydrate();
      const node = nodeAt(indexPath);
      // Handlers that tell a tap from a mouse click read it from the press.
      if (pressEvent) {
        node?.dispatchEvent(new PointerEvent("pointerdown", pressEvent));
      }
      node?.dispatchEvent(new MouseEvent("click", event));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          hydrateOnceReleased();
        }
      },
      { rootMargin: ROOT_MARGIN }
    );
    observer.observe(element);
    // Focus can jump to a card that is not near the viewport yet.
    element.addEventListener("focusin", hydrateOnceReleased);
    element.addEventListener("pointerdown", press);
    element.addEventListener("click", replayClick);
    return () => {
      clearTimeout(releaseTimer);
      observer.disconnect();
      element.removeEventListener("focusin", hydrateOnceReleased);
      element.removeEventListener("pointerdown", press);
      element.removeEventListener("click", replayClick);
      document.removeEventListener("pointerup", release);
      document.removeEventListener("pointercancel", release);
    };
  }, [isHydrated]);

  if (isHydrated) {
    return (
      <div ref={ref} style={{ width: "100%" }}>
        {children}
      </div>
    );
  }
  // React keeps the existing markup of an element whose inner HTML it is told
  // not to compare.
  return (
    <div
      ref={ref}
      style={{ width: "100%" }}
      suppressHydrationWarning
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: "" }}
    />
  );
}

/**
 * Wraps a card of a long list so the browser only pays for the cards near the
 * viewport, whether the card came in the server's HTML or was added later.
 * `id` names the card among the cards of its page. A card added later shows
 * `placeholder`, `likelyHeight` pixels tall, until it nears the viewport.
 * Without a `placeholder` it is drawn in full at once.
 */
export default function HydrateWhenVisible({
  id,
  placeholder,
  likelyHeight,
  children,
}) {
  // Only a card in the page the server sent has HTML to keep.
  const isAddedLater = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  const [wasAddedLater] = useState(isAddedLater);
  const path = useRouter().asPath.split(/[?#]/)[0];
  const idOnSite = `${path} ${id}`;
  return wasAddedLater ? (
    <DrawWhenVisible
      id={idOnSite}
      placeholder={placeholder}
      likelyHeight={likelyHeight}
    >
      {children}
    </DrawWhenVisible>
  ) : (
    <HydrateServerHtmlWhenVisible id={idOnSite} path={path}>
      {children}
    </HydrateServerHtmlWhenVisible>
  );
}
