import { Button, HStack, Text, VStack } from "@chakra-ui/react";
import React, { useState } from "react";

const PAGE_SIZE = 25;

// Renders a long list a page at a time, so a page with hundreds of cards
// doesn't have to render them all up front.
export default function ShowMore({ children, itemName = "results" }) {
  const items = React.Children.toArray(children);
  const [shown, setShown] = useState(PAGE_SIZE);
  const remaining = items.length - shown;

  if (remaining <= 0) return items;

  return (
    <>
      {items.slice(0, shown)}
      <VStack width={"100%"} spacing={2} pt={2}>
        <Text fontSize={"sm"} color={"gray.600"}>
          Showing {shown} of {items.length} {itemName}
        </Text>
        <HStack spacing={2}>
          <Button
            size={"sm"}
            variant={"outline"}
            background={"whiteAlpha.700"}
            onClick={() => setShown(shown + PAGE_SIZE)}
          >
            Show {Math.min(PAGE_SIZE, remaining)} more
          </Button>
          <Button
            size={"sm"}
            variant={"ghost"}
            color={"gray.600"}
            onClick={() => setShown(items.length)}
          >
            Show all
          </Button>
        </HStack>
      </VStack>
    </>
  );
}
