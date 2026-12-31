import { useEffect } from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { useRouter } from "next/router";
import GoogleAnalytics from "../components/GoogleAnalytics";
import { SharedTrafficLightGradient } from "../components/Stats/TrafficLightGradient";
import { GA_MEASUREMENT_ID } from "../lib/analytics.mjs";
import { restoreScrollOnHistoryNavigation } from "../lib/scrollRestoration.mjs";
import theme from "../theme";

function MyApp({ Component, pageProps }) {
  const { events } = useRouter();
  useEffect(() => restoreScrollOnHistoryNavigation(window, events), [events]);

  return (
    <ChakraProvider theme={theme}>
      <SharedTrafficLightGradient />
      <Component {...pageProps} />
      {/* not in the cards the extension embeds, many to a page */}
      {GA_MEASUREMENT_ID && !pageProps.staticFilter && (
        <GoogleAnalytics measurementId={GA_MEASUREMENT_ID} />
      )}
    </ChakraProvider>
  );
}

export default MyApp;
