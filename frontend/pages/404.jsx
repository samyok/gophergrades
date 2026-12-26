import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import PageLayout from "../components/Layout/PageLayout";
import { reporterFromMessage } from "../lib/reporterFromMessage.mjs";
import { sendReport } from "../lib/sendReport.mjs";
import trackEvent from "../lib/track";

const BUTTON_LABELS = {
  sent: "Reported",
  failed: "Try again",
};

const REASONS = {
  "listed.":
    "No instructor listed on the schedule yet, so we don't have any data for them.",
  all: "No data for this course. It may be new or recently renamed.",
  default: "No GopherGrades data here :(",
};

export default function NotFound() {
  const router = useRouter();
  const [status, setStatus] = useState("idle");
  const [reason, setReason] = useState(REASONS.default);
  const [email, setEmail] = useState("");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const r = REASONS[query.get("static") ?? "default"];
    if (r) setReason(r);

    // only the extension's embed knows who is reporting
    if (window.parent === window) return undefined;

    const onMessage = (event) => {
      const reporter = reporterFromMessage(event, window.parent);
      if (reporter) setEmail(reporter);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ requestEmail: true }, "*");

    return () => window.removeEventListener("message", onMessage);
  }, []);

  const onClick = async () => {
    setStatus("sending");
    trackEvent(router.asPath.replaceAll("/", "_"), {
      type: "report-broken-link",
    });
    const sent = await sendReport({
      url: router.asPath,
      email,
      source: window.self === window.top ? "website" : "extension",
    });
    setStatus(sent ? "sent" : "failed");
  };

  return (
    <PageLayout
      footer={false}
      title={"Page not found | Gopher Grades"}
      description={"Gopher Grades has no grade data at this address."}
    >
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
            <Heading as={"h1"} mb={1} fontSize={"lg"}>
              {reason}
            </Heading>
            {status === "failed" ? (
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
            isLoading={status === "sending"}
            variant={status === "sent" ? "solid" : "outline"}
            colorScheme={"red"}
            disabled={status === "sent"}
            onClick={onClick}
          >
            {BUTTON_LABELS[status] ?? "Report"}
          </Button>
        </Flex>
      </Flex>
    </PageLayout>
  );
}
