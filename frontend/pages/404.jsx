import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import PageLayout from "../components/Layout/PageLayout";
import { reporterFromMessage } from "../lib/reporterFromMessage.mjs";
import { sendReport } from "../lib/sendReport.mjs";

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

// The extension's embeds are 110px or 200px tall. Matching their height, not
// `window.parent`, gives the first paint the right layout.
const EMBED = "@media (max-height: 200px)";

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
        px={[4, 5, 10]}
        overflowY={"auto"}
        sx={{ [EMBED]: { px: 2, background: "rgba(255,255,255,0.8)" } }}
      >
        <Flex
          flex={1}
          my={"auto"}
          py={8}
          direction={"column"}
          alignItems={"center"}
          textAlign={"center"}
          gap={8}
          sx={{
            [EMBED]: {
              py: 0,
              flexDirection: ["column", "row"],
              justifyContent: "space-between",
              alignItems: ["stretch", "center"],
              textAlign: "left",
              gap: [3, 4],
            },
          }}
        >
          <Box>
            <Heading
              as={"h1"}
              mb={4}
              maxW={"900px"}
              fontSize={["3xl", "5xl", "6xl"]}
              sx={{
                textWrap: "balance",
                [EMBED]: {
                  mb: 1,
                  maxW: "none",
                  fontSize: "lg",
                  textWrap: "wrap",
                },
              }}
            >
              {reason}
            </Heading>
            {status === "failed" ? (
              <Text
                sx={{ [EMBED]: { fontSize: "sm" } }}
                color={"red.600"}
                role={"alert"}
              >
                We couldn&apos;t send your report. Please try again.
              </Text>
            ) : (
              <Text sx={{ [EMBED]: { fontSize: "sm" } }}>
                Please click the report button if this is a mistake, and
                we&apos;ll be pinged on Discord.
              </Text>
            )}
          </Box>
          <Flex
            direction={["column", "row"]}
            width={["100%", "auto"]}
            flexShrink={0}
            gap={3}
          >
            <Button
              as={NextLink}
              href={"/"}
              width={["100%", "150px"]}
              variant={"outline"}
              colorScheme={"blackAlpha"}
              color={"rgb(91, 0, 19)"}
              sx={{ [EMBED]: { display: "none" } }}
            >
              Search grades
            </Button>
            <Button
              width={["100%", "150px"]}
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
      </Flex>
    </PageLayout>
  );
}
