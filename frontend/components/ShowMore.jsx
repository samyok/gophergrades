import { InfoOutlineIcon } from "@chakra-ui/icons";
import { Box, Button, Flex, HStack, Text } from "@chakra-ui/react";
import Link from "next/link";
import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { disabledPages } from "../lib/config";
import { count, formatNumber } from "../lib/count.mjs";
import { COVID_NOTE, hasCovidNote } from "../lib/covidNote.mjs";
import { letterToColor } from "../lib/letterTo";
import { keyBeforeLoadHere } from "../lib/scrollRestoration.mjs";

const PAGE_SIZE = 25;

// How many items are showing is kept per browser history entry, so going back
// to a page or loading it again restores its list (and scroll position), while
// a fresh visit starts at the first page.
const shownByHistoryEntry = new Map();
const listeners = new Set();
const historyKey = () => window.history.state?.key;
const storageKey = (entryKey) => `shown:${entryKey}`;
const stored = (entryKey) => {
  try {
    return (
      entryKey && Number(window.sessionStorage.getItem(storageKey(entryKey)))
    );
  } catch {
    return 0;
  }
};
const remember = (shown) => {
  shownByHistoryEntry.set(historyKey(), shown);
  try {
    window.sessionStorage.setItem(storageKey(historyKey()), shown);
  } catch {
    // Without storage the list starts at the first page after a page load.
  }
};
const shownStore = {
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => {
    const entryKey = historyKey();
    if (!shownByHistoryEntry.has(entryKey)) {
      // Next gives the entry a new key on a page load: its list moves to it.
      remember(stored(keyBeforeLoadHere()) || PAGE_SIZE);
    }
    return shownByHistoryEntry.get(entryKey);
  },
  getOnServer: () => PAGE_SIZE,
  set: (shown) => {
    remember(shown);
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
  "& b": { flex: "1 1 16em" },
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

const CompactCard = ({ dist }) => {
  const hasAverage = dist.averageGPA > 0;
  const grade = hasAverage ? dist.averageGradeLetter : dist.mostStudents;
  const color = letterToColor(grade);
  const content = (
    <>
      <b>{dist.title}</b>
      <span
        style={{
          background: `var(--chakra-colors-${color}-100)`,
          color: `var(--chakra-colors-${color}-800)`,
        }}
      >
        {hasAverage
          ? `${grade} Average (${dist.averageGPA})`
          : `Most Common: ${grade} (${dist.mostStudentsPercent}%)`}
      </span>
      {hasCovidNote(dist) && (
        <i role={"img"} aria-label={COVID_NOTE} title={COVID_NOTE}>
          <InfoOutlineIcon />
        </i>
      )}
      <small>{count(dist.students, "student")}</small>
    </>
  );
  return (
    <li>
      {dist.href && !disabledPages.includes(dist.href) ? (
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
          <HStack spacing={2}>
            <Button
              size={"sm"}
              variant={"outline"}
              background={"whiteAlpha.700"}
              onClick={() => show(shown + PAGE_SIZE)}
            >
              Show charts for {Math.min(PAGE_SIZE, remaining)} more
            </Button>
            <Button
              size={"sm"}
              variant={"ghost"}
              color={"gray.600"}
              onClick={() => show(items.length)}
            >
              Show all
            </Button>
          </HStack>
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
