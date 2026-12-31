import React from "react";
import { Alert, Badge, HStack, Text, VStack } from "@chakra-ui/react";
import { AiOutlineChrome } from "react-icons/ai";
import { BsBrowserEdge, BsBrowserFirefox } from "react-icons/bs";
import {
  EXTENSION_BROWSERS,
  extensionBannerDisplay,
} from "../lib/extensionBrowser.mjs";
import { dismissExtensionBanner } from "../lib/extensionBannerDismissal.mjs";
import { latestTerm } from "../lib/config";
import { insetFocusRing } from "../lib/focusRing.mjs";

const voidFunc = () => {};

const BrowserBanner = ({ browser, setShowAlert }) => {
  const isFirefox = browser === "firefox";
  const isMicrosoftEdge = browser === "edge";
  const isChrome = browser === "chrome";
  const colorScheme = isFirefox ? "orange" : "green";

  const browserName = browser.charAt(0).toUpperCase() + browser.slice(1);

  return (
    <Alert
      borderRadius={"lg"}
      colorScheme={colorScheme}
      variant={"left-accent"}
      cursor={"pointer"}
      flexWrap={"wrap"}
      columnGap={4}
      rowGap={2}
      _hover={{ opacity: 0.9 }}
      _focusVisible={insetFocusRing}
      as={"a"}
      addRole={false}
      href={isFirefox ? "/firefox" : "/chrome"}
      target={"_blank"}
      rel={"noopener"}
      sx={extensionBannerDisplay(browser, "flex")}
      onClick={() => {
        setShowAlert(false);
        dismissExtensionBanner(window);
      }}
    >
      <Badge bg={`${colorScheme}.600`} variant={"solid"}>
        <HStack py={1.5} px={3}>
          {isChrome && <AiOutlineChrome size={20} />}
          {isMicrosoftEdge && <BsBrowserEdge size={20} />}
          {isFirefox && <BsBrowserFirefox size={20} />}
          <Text>New</Text>
        </HStack>
      </Badge>
      <VStack spacing={0} align={"start"} flex={"1 1 0"}>
        <Text
          color={`${colorScheme}.900`}
          textAlign={"left"}
          className={"hide-if-extension-downloaded"}
        >
          Check out our {browserName} extension!
        </Text>
        <Text
          color={`${colorScheme}.900`}
          textAlign={"left"}
          display={"none"}
          className={"show-if-extension-downloaded"}
        >
          Thanks for downloading our extension!
        </Text>
        <Text fontSize={"xs"} color={`${colorScheme}.700`}>
          Now with data from {latestTerm}.
        </Text>
      </VStack>
    </Alert>
  );
};

// One banner per browser, so the static HTML holds the visitor's: see
// extensionBannerDisplay.
const ChromeExtensionBanner = ({ setShowAlert = voidFunc }) =>
  EXTENSION_BROWSERS.map((browser) => (
    <BrowserBanner
      key={browser}
      browser={browser}
      setShowAlert={setShowAlert}
    />
  ));

export default ChromeExtensionBanner;
