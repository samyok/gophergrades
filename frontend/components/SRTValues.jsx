import { Wrap } from "@chakra-ui/react";
import React from "react";
import BigNumberCard from "./BigNumberCard";
import { count } from "../lib/count.mjs";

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

  const {
    DEEP_UND: deepUnderstanding,
    STIM_INT: interestStimulated,
    // TECH_EFF: techEfficient,
    ACC_SUP: activitiesSupported,
    EFFORT: effort,
    // GRAD_STAND: gradStanding,
    RECC: recommend,
    RESP: respondents,
  } = parsedJson;

  const withResponses = (statement) =>
    `${statement} (${count(respondents, "response")})`;

  return (
    <Wrap spacing={"8px"} width={"100%"} overflow={"visible"} mb={2}>
      {recommend && (
        <BigNumberCard
          source={"Recommend"}
          tooltip={withResponses("I would recommend this class to a friend.")}
          val={recommend?.toFixed(2)}
          outOf={6}
        />
      )}
      {effort && (
        <BigNumberCard
          source={"Effort"}
          tooltip={withResponses("Effort needed to succeed is reasonable.")}
          val={effort?.toFixed(2)}
          outOf={6}
        />
      )}
      {deepUnderstanding && (
        <BigNumberCard
          source={"Understanding"}
          tooltip={withResponses("Deeper understanding of the subject matter.")}
          val={deepUnderstanding?.toFixed(2)}
          outOf={6}
        />
      )}
      {interestStimulated && (
        <BigNumberCard
          source={"Interesting"}
          tooltip={withResponses(
            "Interest in the subject matter was stimulated."
          )}
          val={interestStimulated?.toFixed(2)}
          outOf={6}
        />
      )}
      {activitiesSupported && (
        <BigNumberCard
          source={"Activities"}
          tooltip={withResponses("Activities supported learning.")}
          val={activitiesSupported?.toFixed(2)}
          outOf={6}
        />
      )}
    </Wrap>
  );
};

export default SRTValues;
