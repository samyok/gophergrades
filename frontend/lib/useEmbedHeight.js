import { useEffect, useRef } from "react";

/**
 * Returns a ref for the element holding everything an embedded page shows.
 * The page embedding it (the extension's frame on Schedule Builder) is told
 * that element's height, now and whenever it changes, so the frame can be
 * exactly as tall as its content. Outside a frame it does nothing.
 */
export const useEmbedHeight = () => {
  const ref = useRef(null);

  useEffect(() => {
    if (window.parent === window || !ref.current) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      const height = Math.ceil(entry.borderBoxSize[0].blockSize);
      window.parent.postMessage({ height }, "*");
    });
    observer.observe(ref.current);

    return () => observer.disconnect();
  }, []);

  return ref;
};
