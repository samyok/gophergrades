import { Box, Flex } from "@chakra-ui/react";
import React from "react";
import MyHeading from "./MyHeading";
import PageBackground from "../PageBackground";
import { Footer } from "./Footer";
import { useEmbedHeight } from "../../lib/useEmbedHeight";

const PageLayout = ({
  footer = true,
  children,
  scriptOnly = false,
  ...props
}) => {
  const embedRef = useEmbedHeight();

  if (scriptOnly) {
    return (
      <>
        <MyHeading {...props} />
        <Box as={"main"} ref={embedRef}>
          {children}
        </Box>
      </>
    );
  }
  return (
    <Box>
      <MyHeading {...props} />
      <PageBackground />
      <Flex direction={"row"} justifyContent={"center"}>
        <Box px={[2, 5, 10]} maxW={"1300px"} width={"100%"}>
          <Box as={"main"}>{children}</Box>

          {footer && <Footer />}
        </Box>
      </Flex>
    </Box>
  );
};

export default PageLayout;
