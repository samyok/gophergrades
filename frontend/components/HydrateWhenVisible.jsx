import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/router";

const isServer = typeof window === "undefined";
const subscribeToNothing = () => () => {};

// Hydrate a screen ahead, so a card is interactive before it scrolls into view.
const ROOT_MARGIN = "100% 0px";
// A mouse click is dispatched with the release, a tap's click up to 300ms later.
const CLICK_DELAY_MS = 350;

/**
 * Server-renders its children in full, but leaves that HTML untouched in the
 * browser until it nears the viewport, and only then lets React take it over.
 * A long list is complete in the page source and on screen without the
 * browser paying to hydrate rows nobody has scrolled to.
 */
export default function HydrateWhenVisible({ children }) {
  const ref = useRef(null);
  const path = useRouter().asPath.split(/[?#]/)[0];
  const [serverPath] = useState(path);
  // Only a card in the page the server sent has HTML to keep. One added later
  // (a client-side navigation, Show more) renders in full from the start.
  const isAddedLater = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  const [isHydrated, setIsHydrated] = useState(isServer || isAddedLater);

  // The kept HTML belongs to the page the server sent: a wrapper the next page
  // reuses must render that page's data, and keep rendering from then on.
  if (!isHydrated && path !== serverPath) setIsHydrated(true);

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
        if (isDue) hydrate();
      }, CLICK_DELAY_MS);
    };
    const press = () => {
      clearTimeout(releaseTimer);
      isPressed = true;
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
      nodeAt(indexPath)?.dispatchEvent(new MouseEvent("click", event));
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
