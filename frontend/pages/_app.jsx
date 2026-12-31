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

  // not the cards the extension embeds, many to a page
  const embedded = Boolean(pageProps.staticFilter);
  useEffect(() => {
    if (embedded) return undefined;
    sendVisit("page_view");
    // a shallow change is a search being typed, counted as a search
    const onRouteChange = (url, { shallow }) => {
      if (!shallow) sendVisit("page_view");
    };
    events.on("routeChangeComplete", onRouteChange);
    return () => events.off("routeChangeComplete", onRouteChange);
  }, [embedded, events]);

  return (
    <ChakraProvider theme={theme}>
      <SharedTrafficLightGradient />
      <Component {...pageProps} />
    </ChakraProvider>
  );
}

export default MyApp;
