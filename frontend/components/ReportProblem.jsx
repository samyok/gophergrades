import {
  Box,
  Button,
  Flex,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
} from "@chakra-ui/react";
import { useRouter } from "next/router";
import React, { useEffect, useId, useRef, useState } from "react";
import { focusRing } from "../lib/focusRing.mjs";
import { hideInPrint } from "../lib/printStyles.mjs";
import { REPORT_PROBLEMS, problemsOn } from "../lib/reportProblems.mjs";
import { sendReport } from "../lib/sendReport.mjs";
import { tapTarget } from "../lib/tapTarget.mjs";

// The link is 21px tall; the area around it stays inside the 16px gaps above
// and below the line.
const linkTapTarget = tapTarget({ above: 12, below: 11 });

// The widest the open list may be: the screen, less a 16px gap on each side.
const MENU_MAX_WIDTH = "calc(100vw - 32px)";

const PROMPTS = {
  sent: "Thanks, your report was sent.",
  failed: "We couldn't send your report.",
};

// A line under a page's cards for telling the maintainers its data is wrong.
// One report can be sent per visit to the page: the link goes once it is sent.
// `shows` is what the page has (see `problemsOn`), so the list offers only
// the problems it can have.
export default function ReportProblem({ shows }) {
  const router = useRouter();
  const [status, setStatus] = useState("idle");
  const promptId = useId();
  const lineRef = useRef(null);
  const promptRef = useRef(null);
  const linkRef = useRef(null);

  // The link is disabled while a report sends and goes once it is sent, and
  // either way the browser drops focus to the page. Put it back on what the
  // result left, unless the visitor has moved to something else meanwhile.
  useEffect(() => {
    if (status !== "sent" && status !== "failed") return;
    const focused = document.activeElement;
    const isElsewhere =
      focused !== document.body && !lineRef.current.contains(focused);
    if (isElsewhere) return;
    const target = status === "sent" ? promptRef.current : linkRef.current;
    target.focus({ preventScroll: true });
  }, [status]);

  const report = async (problem) => {
    setStatus("sending");
    const sent = await sendReport({
      url: router.asPath,
      source: "website",
      problem,
    });
    setStatus(sent ? "sent" : "failed");
  };

  return (
    <Flex
      ref={lineRef}
      wrap={"wrap"}
      columnGap={1}
      fontSize={"sm"}
      color={"gray.600"}
      aria-live={"polite"}
      sx={hideInPrint}
    >
      {/* Each changing text has its own element (see the 404 page). */}
      <Box
        as={"span"}
        ref={promptRef}
        id={promptId}
        tabIndex={status === "sent" ? -1 : undefined}
        borderRadius={"sm"}
        _focusVisible={focusRing}
      >
        {PROMPTS[status] ?? "See something wrong?"}
      </Box>
      {status !== "sent" && (
        // Fixed, so the closed list (hidden but laid out) can't widen the page.
        <Menu strategy={"fixed"}>
          <MenuButton
            as={Button}
            ref={linkRef}
            aria-describedby={status === "failed" ? promptId : undefined}
            variant={"link"}
            fontSize={"sm"}
            fontWeight={500}
            color={"gray.700"}
            isLoading={status === "sending"}
            sx={linkTapTarget}
          >
            <span>
              {status === "failed" ? "Try again" : "Report a problem"}
            </span>
          </MenuButton>
          <MenuList
            color={"gray.800"}
            minW={`min(var(--chakra-sizes-3xs), ${MENU_MAX_WIDTH})`}
            maxW={MENU_MAX_WIDTH}
          >
            {problemsOn(shows).map((problem) => (
              <MenuItem key={problem} onClick={() => report(problem)}>
                {REPORT_PROBLEMS[problem]}
              </MenuItem>
            ))}
          </MenuList>
        </Menu>
      )}
    </Flex>
  );
}
