import { InfoOutlineIcon } from "@chakra-ui/icons";
import { Box, Button, Flex, Text, Tooltip } from "@chakra-ui/react";
import Link from "next/link";
import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { disabledPages } from "../lib/config";
import { count, formatNumber } from "../lib/count.mjs";
import { COVID_NOTE, hasCovidNote } from "../lib/covidNote.mjs";
import { focusRing } from "../lib/focusRing.mjs";
import { gradeSummary } from "../lib/gradeSummary.mjs";
import { letterToColor } from "../lib/letterTo";
import { useTappedNote } from "../lib/useTappedNote";
import { hideInPrint } from "../lib/printStyles.mjs";
import { tapTarget } from "../lib/tapTarget.mjs";

const PAGE_SIZE = 25;

// The buttons are 32px tall and the outlined one's border takes 1px of the
// extension; the extra area stays inside the 8px above them and the 16px gap
// to the list below.
const buttonTapTarget = tapTarget({ above: 7, below: 7 });

// With large browser text a label can be wider than a phone, so the button
// grows taller and wraps its label instead of running off the screen.
const wrappingButton = {
  height: "auto",
  minHeight: 8,
  maxWidth: "100%",
  py: 1,
  whiteSpace: "normal",
};

// How many items are showing is kept per browser history entry, so going back
// to a page restores its list (and scroll position), while a fresh visit
// starts at the first page.
const shownByHistoryEntry = new Map();
const listeners = new Set();
const historyKey = () => window.history.state?.key;
const shownStore = {
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => shownByHistoryEntry.get(historyKey()) ?? PAGE_SIZE,
  getOnServer: () => PAGE_SIZE,
  set: (shown) => {
    shownByHistoryEntry.set(historyKey(), shown);
    listeners.forEach((listener) => listener());
  },
};

// A card without its charts, on one line. Hundreds of these can be on a page,
// so they are plain elements styled once from their list instead of a Chakra
// component each. The tags copy the look of the ones on a full card.
const tagStyles = {
  flexShrink: 0,
  fontSize: "xs",
  lineHeight: 1.2,
  whiteSpace: "nowrap",
};
const compactListStyles = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  width: "100%",
  listStyleType: "none",
  "& > li > *": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 3,
    rowGap: 1.5,
    padding: "10px 20px",
    borderRadius: 8,
    background: "rgba(255,255,255,0.35)",
    boxShadow: "0px 0px 4px rgba(111, 19, 29, 0.1)",
  },
  "& > li > a:hover": {
    background: "rgba(255,255,255,0.25)",
    boxShadow: "0px 0px 4px rgba(111, 19, 29, 0.175)",
  },
  "& > li > a:focus-visible": focusRing,
  "& h2": { flex: "1 1 16em", fontWeight: "bold" },
  "& span": { ...tagStyles, px: 2, py: 1, borderRadius: "md", fontWeight: 500 },
  "& i": { display: "flex", fontSize: "xs", color: "blackAlpha.800" },
  "& small": {
    ...tagStyles,
    px: 1,
    borderRadius: "sm",
    fontWeight: "bold",
    textTransform: "uppercase",
    background: "gray.100",
    color: "gray.800",
  },
};

// Hover shows the icon's title. Touch has no hover, so a tap opens a tooltip,
// which is drawn only while it is open.
const CompactCovidNote = () => {
  const { isOpen, iconProps } = useTappedNote();
  const icon = (
    <i role={"img"} aria-label={COVID_NOTE} title={COVID_NOTE} {...iconProps}>
      <InfoOutlineIcon />
    </i>
  );
  return isOpen ? (
    <Tooltip label={COVID_NOTE} hasArrow isOpen>
      {icon}
    </Tooltip>
  ) : (
    icon
  );
};

const CompactCard = ({ dist }) => {
  const { grade, label } = gradeSummary(dist);
  const color = letterToColor(grade);
  const isLink = Boolean(dist.href) && !disabledPages.includes(dist.href);
  const content = (
    <>
      <h2>{dist.title}</h2>
      <span
        style={{
          background: `var(--chakra-colors-${color}-100)`,
          color: `var(--chakra-colors-${color}-800)`,
        }}
      >
        {label}
      </span>
      {hasCovidNote(dist) && <CompactCovidNote />}
      <small>{count(dist.students, "student")}</small>
    </>
  );
  return (
    <li>
      {isLink ? (
        <Link href={dist.href} prefetch={false}>
          {content}
        </Link>
      ) : (
        <div>{content}</div>
      )}
    </li>
  );
};

// Renders a long list of distribution cards with charts for a page of them at
// a time, so a page with hundreds of cards doesn't have to draw them all up
// front. The rest are compact cards without charts, so every one is still on
// the page and in the server-rendered HTML with its link.
export default function ShowMore({ children, itemName = "results" }) {
  const items = React.Children.toArray(children);
  const shown = useSyncExternalStore(
    shownStore.subscribe,
    shownStore.get,
    shownStore.getOnServer
  );
  const remaining = items.length - shown;
  const controlRef = useRef(null);
  const lastShownRef = useRef(null);

  // keep keyboard focus in reading order: move it from the button that was
  // just pressed to the first item it revealed
  useEffect(() => {
    lastShownRef.current?.nextElementSibling
      ?.querySelector("a, button")
      ?.focus({ preventScroll: true });
  }, [shown]);

  const show = (shownCount) => {
    lastShownRef.current = controlRef.current.previousElementSibling;
    shownStore.set(shownCount);
  };

  return (
    <>
      {items.slice(0, shown)}
      {remaining > 0 && (
        <Flex
          ref={controlRef}
          width={"100%"}
          wrap={"wrap"}
          align={"center"}
          justify={"space-between"}
          gap={2}
          pt={2}
        >
          <Text fontSize={"sm"} color={"gray.600"}>
            {formatNumber(remaining)} more {itemName}
          </Text>
          <Flex
            wrap={"wrap"}
            align={"center"}
            columnGap={2}
            // stacked buttons each reach 7px into the gap between them
            rowGap={4}
            maxWidth={"100%"}
            sx={hideInPrint}
          >
            <Button
              size={"sm"}
              variant={"outline"}
              background={"whiteAlpha.700"}
              {...wrappingButton}
              sx={buttonTapTarget}
              onClick={() => show(shown + PAGE_SIZE)}
            >
              Show charts for {Math.min(PAGE_SIZE, remaining)} more
            </Button>
            <Button
              size={"sm"}
              variant={"ghost"}
              color={"gray.600"}
              {...wrappingButton}
              sx={buttonTapTarget}
              onClick={() => show(items.length)}
            >
              Show all
            </Button>
          </Flex>
        </Flex>
      )}
      {remaining > 0 && (
        // Safari drops list semantics from lists styled without markers.
        <Box as={"ul"} role={"list"} sx={compactListStyles}>
          {items.slice(shown).map(({ key, props: { dist } }) => (
            <CompactCard key={key} dist={dist} />
          ))}
        </Box>
      )}
    </>
  );
}
