import { ChakraProvider } from "@chakra-ui/react";
import { SharedTrafficLightGradient } from "../components/Stats/TrafficLightGradient";
import theme from "../theme";

function MyApp({ Component, pageProps }) {
  return (
    <ChakraProvider theme={theme}>
      <SharedTrafficLightGradient />
      <Component {...pageProps} />
    </ChakraProvider>
  );
}

export default MyApp;
