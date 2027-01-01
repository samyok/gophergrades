import { Box, Button, Flex, Heading } from "@chakra-ui/react";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import PageLayout from "./PageLayout";
import { useEmbedHeight } from "../../lib/useEmbedHeight";

// The extension's embeds start at most 200px tall. Matching their height gives
// them the right layout on the first paint, before `framed` is known; after
// that an embed keeps it at any height, since its frame grows to fit it.
const EMBED_HEIGHT = "@media (max-height: 200px)";

/**
 * A page that is only a centered message: a heading, a line under it and a
 * link back to the search, plus any buttons passed as children. Inside the
 * extension's embed it becomes one compact row.
 */
const MessagePage = ({ heading, message, children, ...props }) => {
  const embedRef = useEmbedHeight();
  const [framed, setFramed] = useState(null);

  useEffect(() => setFramed(window.parent !== window), []);

  const embedStyles = (styles) => {
    if (framed === null) return { [EMBED_HEIGHT]: styles };
    return framed ? styles : {};
  };

  return (
    <PageLayout footer={false} {...props}>
      <Flex
        position={"fixed"}
        inset={0}
        px={[4, 5, 10]}
        overflowY={"auto"}
        sx={embedStyles({ px: 2, background: "rgba(255,255,255,0.8)" })}
      >
        <Flex
          ref={embedRef}
          flex={1}
          my={"auto"}
          py={8}
          direction={"column"}
          alignItems={"center"}
          textAlign={"center"}
          gap={8}
          sx={embedStyles({
            py: 0,
            flexDirection: ["column", "row"],
            justifyContent: "space-between",
            alignItems: ["stretch", "center"],
            textAlign: "left",
            gap: [3, 4],
          })}
        >
          <Box>
            <Heading
              as={"h1"}
              mb={4}
              maxW={"900px"}
              fontSize={["3xl", "5xl", "6xl"]}
              sx={{
                textWrap: "balance",
                ...embedStyles({
                  mb: 1,
                  maxW: "none",
                  fontSize: "lg",
                  textWrap: "wrap",
                }),
              }}
            >
              {heading}
            </Heading>
            <Box sx={embedStyles({ fontSize: "sm" })}>{message}</Box>
          </Box>
          <Flex
            direction={["column", "row"]}
            width={["100%", "auto"]}
            flexShrink={0}
            gap={3}
            // The search button is all this row has, and an embed hides it.
            sx={children ? undefined : embedStyles({ display: "none" })}
          >
            <Button
              as={NextLink}
              href={"/"}
              width={["100%", "150px"]}
              variant={"outline"}
              colorScheme={"blackAlpha"}
              color={"rgb(91, 0, 19)"}
              sx={embedStyles({ display: "none" })}
            >
              Search grades
            </Button>
            {children}
          </Flex>
        </Flex>
      </Flex>
    </PageLayout>
  );
};

export default MessagePage;
