import { Box, Button, HStack, Link, Text, VStack } from "@chakra-ui/react";
import NextLink from "next/link";
import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { disabledPages } from "../lib/config";

const PAGE_SIZE = 25;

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
  set: (count) => {
    shownByHistoryEntry.set(historyKey(), count);
    listeners.forEach((listener) => listener());
  },
};

// Renders a long list of distribution cards a page at a time, so a page with
// hundreds of cards doesn't have to render them all up front. The cards not
// shown yet are listed by name below, linked to their pages, so they stay in
// the server-rendered HTML for search engines, find-in-page and no-JS visitors.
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

  const show = (count) => {
    lastShownRef.current = controlRef.current.previousElementSibling;
    shownStore.set(count);
  };

  return (
    <>
      {items.slice(0, shown)}
      {remaining > 0 && (
        <VStack ref={controlRef} width={"100%"} spacing={2} pt={2}>
          <Text fontSize={"sm"} color={"gray.600"}>
            Showing {shown} of {items.length} {itemName}
          </Text>
          <HStack spacing={2}>
            <Button
              size={"sm"}
              variant={"outline"}
              background={"whiteAlpha.700"}
              onClick={() => show(shown + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, remaining)} more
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
        </VStack>
      )}
      {remaining > 0 && (
        <Box
          as={"ul"}
          // Safari drops list semantics from lists styled without markers.
          role={"list"}
          width={"100%"}
          listStyleType={"none"}
          fontSize={"sm"}
          color={"gray.700"}
          sx={{ columnWidth: "18em", columnGap: 6 }}
        >
          {items.slice(shown).map(({ key, props: { dist } }) => (
            <Text as={"li"} key={key} noOfLines={1} py={0.5}>
              {dist.href && !disabledPages.includes(dist.href) ? (
                <Link as={NextLink} href={dist.href} prefetch={false}>
                  {dist.title}
                </Link>
              ) : (
                dist.title
              )}
            </Text>
          ))}
        </Box>
      )}
    </>
  );
}
