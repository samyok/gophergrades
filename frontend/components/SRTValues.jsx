import { Wrap } from "@chakra-ui/react";
import React from "react";
import BigNumberCard, { PHONE_BASIS } from "./BigNumberCard";
import { srtCards } from "../lib/srtCards.mjs";
import { percentileNotes } from "../lib/srtPercentiles.mjs";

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

// Five cards wrap 3+2, not 4+1: four cards a quarter of the row wide do not
// fit beside their gaps. A card is never narrower than its content, so rows
// that hold fewer than four keep their widths. From lg up all five fit.
const FIVE_CARD_BASIS = { base: PHONE_BASIS, sm: "25%", lg: "auto" };

const SRTValues = ({ srtValues, percentiles = {} }) => {
  const notes = percentileNotes(percentiles);
  const parsedJson = parseJSON(srtValues);
  if (!parsedJson) return null;
  const cards = srtCards(parsedJson);
  if (cards.length === 0) return null;

  return (
    <Wrap spacing={"8px"} width={"100%"} overflow={"visible"} mb={2}>
      {cards.map(({ source, tooltip, val }) => (
        <BigNumberCard
          key={source}
          source={source}
          tooltip={tooltip}
          val={val}
          note={notes[source]}
          outOf={6}
          flexBasis={cards.length === 5 ? FIVE_CARD_BASIS : undefined}
        />
      ))}
    </Wrap>
  );
};

export default SRTValues;
