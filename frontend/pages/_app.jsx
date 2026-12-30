import { useEffect } from "react";
import { Provider as ChakraProvider } from "@chakra-ui/react/provider";
import { useRouter } from "next/router";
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
    </ChakraProvider>
  );
}

export default MyApp;
