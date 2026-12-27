import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/router";

const isServer = typeof window === "undefined";
const useIsomorphicLayoutEffect = isServer ? useEffect : useLayoutEffect;

// Hydrate a screen ahead, so a card is interactive before it scrolls into view.
const ROOT_MARGIN = "100% 0px";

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
  const [isHydrated, setIsHydrated] = useState(isServer);

  // The kept HTML belongs to the page the server sent: a wrapper the next page
  // reuses must render that page's data, and keep rendering from then on.
  if (!isHydrated && path !== serverPath) setIsHydrated(true);

  // On a client-side navigation there is no server HTML to keep.
  useIsomorphicLayoutEffect(() => {
    if (!ref.current.hasChildNodes()) setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (isHydrated) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setIsHydrated(true);
      },
      { rootMargin: ROOT_MARGIN }
    );
    const element = ref.current;
    observer.observe(element);
    // Focus can jump to a card that is not near the viewport yet. Taking the
    // card over replaces its nodes, so hand focus to the matching new node.
    const hydrateFocused = (event) => {
      const indexPath = [];
      for (let node = event.target; node !== element; node = node.parentNode) {
        indexPath.unshift(
          Array.prototype.indexOf.call(node.parentNode.children, node)
        );
      }
      flushSync(() => setIsHydrated(true));
      indexPath
        .reduce((node, index) => node?.children[index], element)
        ?.focus({ preventScroll: true });
    };
    element.addEventListener("focusin", hydrateFocused);
    return () => {
      observer.disconnect();
      element.removeEventListener("focusin", hydrateFocused);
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
