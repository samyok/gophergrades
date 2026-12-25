import { Wrap } from "@chakra-ui/react";
import React from "react";
import BigNumberCard from "./BigNumberCard";
import { srtCards } from "../lib/srtCards.mjs";

const parseJSON = (str) => {
  let result = {};
  try {
    result = JSON.parse(str);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error("Error parsing JSON", e);
  }
  return result;
};

const SRTValues = ({ srtValues }) => {
  const parsedJson = parseJSON(srtValues);
  if (!parsedJson) return null;

  return (
    <Wrap spacing={"8px"} width={"100%"} overflow={"visible"} mb={2}>
      {srtCards(parsedJson).map(
        (card) =>
          card && (
            <BigNumberCard
              key={card.source}
              source={card.source}
              tooltip={card.tooltip}
              val={card.val}
              outOf={6}
            />
          )
      )}
    </Wrap>
  );
};

export default SRTValues;
