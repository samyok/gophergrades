import { ColorModeScript } from "@chakra-ui/react";
import { Head, Html, Main, NextScript } from "next/document";
import { extensionBrowserScript } from "../lib/extensionBrowser.mjs";
import { searchLinkScript } from "../lib/searchLinkHero.mjs";
import theme from "../theme";

export default function Document() {
  return (
    <Html lang={"en"}>
      <Head>
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: searchLinkScript }} />
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: extensionBrowserScript }} />
      </Head>
      <body>
        <ColorModeScript initialColorMode={theme.config.initialColorMode} />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
