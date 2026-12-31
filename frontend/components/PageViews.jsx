import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { sendVisit, trackEngagement } from "../lib/analytics.mjs";

/**
 * Counts each page shown. Rendered after the page, so that its effects run
 * once the page's own have given the tab its title: Next announces a page
 * change before that, while the tab still names the page before.
 */
const PageViews = () => {
  const { events } = useRouter();
  const [view, setView] = useState({});

  useEffect(() => trackEngagement(), []);

  useEffect(() => sendVisit("page_view", view), [view]);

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
