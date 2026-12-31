import { useEffect } from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { useRouter } from "next/router";
import PageViews from "../components/PageViews";
import { SharedTrafficLightGradient } from "../components/Stats/TrafficLightGradient";
import { restoreScrollOnHistoryNavigation } from "../lib/scrollRestoration.mjs";
import theme from "../theme";

function MyApp({ Component, pageProps }) {
  const { events } = useRouter();
  useEffect(() => restoreScrollOnHistoryNavigation(window, events), [events]);

  return (
    <ChakraProvider theme={theme}>
      <SharedTrafficLightGradient />
      <Component {...pageProps} />
      <PageViews />
    </ChakraProvider>
  );
}

export default MyApp;
