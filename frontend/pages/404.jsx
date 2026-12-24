import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import PageLayout from "../components/Layout/PageLayout";
import { sendReport } from "../lib/sendReport.mjs";
import trackEvent from "../lib/track";

const REASONS = {
  "listed.":
    "No instructor listed on the schedule yet, so we don't have any data for them.",
  all: "No data for this course. It may be new or recently renamed.",
  default: "No GopherGrades data here :(",
};

export default function NotFound() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState(REASONS.default);
  const [email, setEmail] = useState("");

  useEffect(() => {
    const onMessage = (event) => {
      setEmail(event.data?.email ?? "unknown");
    };
    window.addEventListener("message", onMessage);

    const query = new URLSearchParams(window.location.search);
    const r = REASONS[query.get("static") ?? "default"];
    if (r) setReason(r);

    return () => window.removeEventListener("message", onMessage);
  }, []);

  const onClick = async () => {
    setLoading(true);
    setFailed(false);
    trackEvent(router.asPath.replaceAll("/", "_"), {
      type: "report-broken-link",
    });
    const sent = await sendReport({
      url: router.asPath,
      email,
      source: window.self === window.top ? "website" : "extension",
    });
    setLoading(false);
    setSubmitted(sent);
    setFailed(!sent);
  };

  let buttonLabel = "Report";
  if (submitted) buttonLabel = "Reported";
  else if (failed) buttonLabel = "Try again";

  return (
    <PageLayout footer={false}>
      <Flex
        position={"fixed"}
        inset={0}
        px={2}
        overflowY={"auto"}
        background={"rgba(255,255,255,0.8)"}
      >
        <Flex
          flex={1}
          my={"auto"}
          direction={["column", "row"]}
          justifyContent={"space-between"}
          alignItems={["stretch", "center"]}
          gap={[3, 4]}
        >
          <Box>
            <Heading mb={1} fontSize={"lg"}>
              {reason}
            </Heading>
            {failed ? (
              <Text fontSize={"sm"} color={"red.600"} role={"alert"}>
                We couldn&apos;t send your report. Please try again.
              </Text>
            ) : (
              <Text fontSize={"sm"}>
                Please click the report button if this is a mistake, and
                we&apos;ll be pinged on Discord.
              </Text>
            )}
          </Box>
          <Button
            width={["100%", "150px"]}
            flexShrink={0}
            isLoading={loading}
            variant={submitted ? "solid" : "outline"}
            colorScheme={"red"}
            disabled={submitted}
            onClick={onClick}
          >
            {buttonLabel}
          </Button>
        </Flex>
      </Flex>
    </PageLayout>
  );
}
