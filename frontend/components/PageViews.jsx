import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/router";
import { sendVisit, trackEngagement } from "../lib/analytics.mjs";

/**
 * Counts each page shown. Rendered after the page, so that its effects run
 * once the page's own have given the tab its title: Next announces a page
 * change before that, while the tab still names the page before.
 */
const PageViews = () => {
  const { events, isReady } = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState(null);

  useEffect(() => {
    setHydrated(true);
    return trackEngagement();
  }, []);

  // a search in the address names the tab one render after useSearch can read
  // it, which is once the page is hydrated and the router has its query
  useEffect(() => {
    if (hydrated && isReady) setView((current) => current ?? {});
  }, [hydrated, isReady]);

  useEffect(() => {
    if (view) {
      sendVisit("page_view", view);
      return undefined;
    }
    // someone who leaves before that render has still seen the page
    const onLeave = () => flushSync(() => setView({}));
    window.addEventListener("pagehide", onLeave);
    return () => window.removeEventListener("pagehide", onLeave);
  }, [view]);

  useEffect(() => {
    // the address of the page before, which the browser's own referrer
    // stops giving once pages change without a load
    let previous = window.location.href;
    // a shallow change is a search being typed, counted as a search
    const onRouteChange = (url, { shallow }) => {
      if (!shallow) setView({ referrer: previous });
      previous = window.location.href;
    };
    // a search typed on a class page changes only the hash
    const onHashChange = () => {
      previous = window.location.href;
    };
    events.on("routeChangeComplete", onRouteChange);
    events.on("hashChangeComplete", onHashChange);
    return () => {
      events.off("routeChangeComplete", onRouteChange);
      events.off("hashChangeComplete", onHashChange);
    };
  }, [events]);

  return null;
};

export default PageViews;
