import { Box, Center, Spinner } from "@chakra-ui/react";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/router";
import { disabledPages } from "../lib/config";
import { focusRing, insetFocusRing } from "../lib/focusRing.mjs";

export const CARD_PADDING_X = 20;

export default function Card({
  children,
  href = "",
  style,
  isSummary,
  isExternal = false,
  onNavigate = () => {},
  isStatic = false,
  ...props
}) {
  // eslint-disable-next-line no-param-reassign
  if (disabledPages.includes(href)) href = "";
  const router = useRouter();
  const [clicked, setClicked] = useState(false);
  const extraStyles = style || {};
  const hoverStyles = href
    ? {
        cursor: "pointer",
        boxShadow: "0px 0px 4px rgba(111, 19, 29, 0.175)",
        background: "rgba(255,255,255,0.25)",
        transition: "opacity 0.1s",
      }
    : {};

  const summaryStyles = isSummary
    ? {
        background: "rgba(255,255,255,0.85)",
        padding: "36px 20px",
      }
    : {};
  const staticStyles = isStatic
    ? {
        padding: 0,
        margin: 0,
      }
    : {};
  // A style prop, not inline, so the focus ring can replace it.
  let boxShadow = "0px 0px 4px rgba(111, 19, 29, 0.1)";
  if (isSummary) boxShadow = "0px 0px 6px rgba(111, 19, 29, 0.175)";
  if (isStatic) boxShadow = "none";
  // An embedded card fills its iframe, which would clip a ring drawn outside it.
  const ring = isStatic ? insetFocusRing : focusRing;
  const isLink = Boolean(href) && !isStatic;
  let elementProps = { as: "div" };
  if (isLink) {
    // The card itself is the link: one control, one Tab stop.
    elementProps = {
      as: Link,
      href,
      display: "block",
      target: isExternal ? "_blank" : undefined,
      onNavigate: () => {
        setClicked(true);
        onNavigate();
      },
    };
  } else if (href) {
    // Block, so the button is not set on a text line with space around it.
    elementProps = { as: "button", display: "block" };
  }

  return (
    <Box
      background={"rgba(255,255,255,0.35)"}
      boxShadow={boxShadow}
      // also while hovered, where the hover shadow would otherwise replace it
      _focusVisible={{ ...ring, _hover: ring }}
      {...elementProps}
      sx={{ "@media print": { breakInside: "avoid" } }}
      style={{
        borderRadius: 8,
        width: "100%",
        padding: `12px ${CARD_PADDING_X}px`,
        position: "relative",
        textAlign: "left",
        ...summaryStyles,
        ...extraStyles,
        ...staticStyles,
      }}
      _hover={hoverStyles}
      onClick={
        isStatic
          ? () => {
              const path = router.asPath.split("?")[0];
              window.parent.postMessage(
                { url: `https://umn.lol${path}?ref=ext` },
                "*"
              );
            }
          : undefined
      }
      {...props}
    >
      {children}
      {clicked && (
        // The 20px padding has no room for a spinner beside the title, so it
        // sits on a badge in the middle of the card, over a veil. The height
        // cap keeps it near the title of a card taller than the screen.
        <Box
          position={"absolute"}
          inset={0}
          borderRadius={"inherit"}
          background={"rgba(255,255,255,0.6)"}
        >
          <Center height={"100%"} maxHeight={"200px"}>
            <Center
              boxSize={8}
              borderRadius={"full"}
              bg={"white"}
              boxShadow={"md"}
            >
              <Spinner size={"sm"} />
            </Center>
          </Center>
        </Box>
      )}
    </Box>
  );
}
