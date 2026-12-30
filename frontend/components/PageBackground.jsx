import { Box } from "@chakra-ui/react";
import React from "react";
import { hideInPrint } from "../lib/printStyles.mjs";

const PageBackground = () => {
  return (
    <Box
      sx={hideInPrint}
      style={{
        zIndex: -1,
        position: "fixed",
        width: "100vw",
        height: "100vh",
        top: 0,
        left: 0,
        background:
          "url(/images/background-sm.webp) no-repeat left center fixed",
        backgroundSize: "cover",
      }}
    />
  );
};

export default PageBackground;
