import {
  Badge,
  Heading,
  HStack,
  Tooltip,
  useDisclosure,
  useOutsideClick,
  VStack,
  WrapItem,
} from "@chakra-ui/react";
import React, { useRef } from "react";
import { InfoOutlineIcon } from "@chakra-ui/icons";
import Card from "./Card";
import { focusRing } from "../lib/focusRing.mjs";
import { hideInPrint } from "../lib/printStyles.mjs";
import { tapTarget } from "../lib/tapTarget.mjs";

// The label is 18px tall; the extra area is the card's own bottom padding.
const labelTapTarget = tapTarget({ above: 6, below: 20 });

const BigNumberCard = ({
  val,
  outOf,
  source,
  href,
  style,
  flexBasis,
  tooltip = "",
}) => {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const labelRef = useRef(null);
  // Safari does not focus a tapped button, so blur alone would never close it.
  useOutsideClick({ ref: labelRef, handler: onClose, enabled: isOpen });

  return (
    <WrapItem flexGrow={1} flexBasis={flexBasis}>
      <Card
        isSummary
        style={{
          paddingTop: 20,
          paddingBottom: 20,
          ...style,
        }}
        href={href}
        isExternal
      >
        <VStack align={"center"} spacing={0}>
          <HStack align={"start"}>
            <Heading as={"p"} color={"black"} size={"2xl"} m={0}>
              {val}
            </Heading>
            <Heading as={"p"} color={"black"} size={"md"} pt={2}>
              /{outOf}
            </Heading>
          </HStack>
          <Tooltip
            label={tooltip}
            hasArrow
            textAlign={"center"}
            isOpen={isOpen}
            onOpen={onOpen}
            onClose={onClose}
            closeOnClick={false}
          >
            <Badge
              ref={labelRef}
              {...(tooltip && {
                as: "button",
                type: "button",
                onClick: onOpen,
                _focusVisible: focusRing,
                sx: labelTapTarget,
              })}
              color={"gray.600"}
              background={"transparent"}
              display={"flex"}
              alignItems={"center"}
            >
              {source} {tooltip && <InfoOutlineIcon ml={1} sx={hideInPrint} />}
            </Badge>
          </Tooltip>
        </VStack>
      </Card>
    </WrapItem>
  );
};

export default BigNumberCard;
