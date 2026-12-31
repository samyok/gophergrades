import { useEffect } from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { useRouter } from "next/router";
import { SharedTrafficLightGradient } from "../components/Stats/TrafficLightGradient";
import { sendVisit } from "../lib/analytics.mjs";
import { restoreScrollOnHistoryNavigation } from "../lib/scrollRestoration.mjs";
import theme from "../theme";

function MyApp({ Component, pageProps }) {
  const { events } = useRouter();
  useEffect(() => restoreScrollOnHistoryNavigation(window, events), [events]);

  useEffect(() => {
    sendVisit("page_view");
    // the address of the page before, which the browser's own referrer
    // stops giving once pages change without a load
    let previous = window.location.href;
    // a shallow change is a search being typed, counted as a search
    const onRouteChange = (url, { shallow }) => {
      if (!shallow) sendVisit("page_view", { referrer: previous });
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

  return (
    <ChakraProvider theme={theme}>
      <SharedTrafficLightGradient />
      <Component {...pageProps} />
    </ChakraProvider>
  );
}

export default MyApp;
