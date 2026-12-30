import {
  Avatar,
  Box,
  Button,
  Divider,
  Heading,
  HStack,
  IconButton,
  Text,
  Tooltip,
  VStack,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import NextLink from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { FaGithub, FaHome, FaLinkedinIn } from "react-icons/fa";
import LinkButton from "../LinkButton";
import { footerOverrides, latestTerm } from "../../lib/config";
import { initials, placeholderColors } from "../../lib/avatarPlaceholder.mjs";
import { avatarUrl } from "../../lib/avatarUrl.mjs";
import { getContributors } from "../../lib/contributors.mjs";
import { focusRing } from "../../lib/focusRing.mjs";
import { hideInPrint } from "../../lib/printStyles.mjs";

const SMALL_AVATAR_PX = 48;
const BIG_AVATAR_PX = 96;
// How close the footer gets to the screen before its avatar images load.
const LOAD_MARGIN = "600px";

const GithubAvatar = ({ name, displayName, ...props }) => {
  const { background, color } = placeholderColors(name);
  return (
    <WrapItem>
      <Tooltip label={name} placement={"top"} hasArrow>
        <Avatar
          size={"md"}
          name={name}
          getInitials={() => initials(displayName)}
          color={color}
          transitionDuration={"200ms"}
          _focusVisible={focusRing}
          // the picture is dimmed until hovered; the initials never are
          sx={{
            "&:not([data-loaded])": { bg: background },
            "&[data-loaded]:not(:hover)": { opacity: 0.7 },
          }}
          {...props}
        />
      </Tooltip>
    </WrapItem>
  );
};

const byIndex = (a, b) => a.index - b.index;

// The lead cards as they stand before the contributors load, so the footer
// below them is not pushed down when they do.
const leadPlaceholders = Object.entries(footerOverrides)
  .filter(([, override]) => override.big)
  .map(([login, override]) => ({ login, ...override }))
  .sort(byIndex);

const ContributorGroup = () => {
  const [contributors, setContributors] = useState([]);
  const [bigContributors, setBigContributors] = useState(leadPlaceholders);
  const [isNearScreen, setIsNearScreen] = useState(false);
  const groupRef = useRef(null);
  useEffect(() => {
    getContributors().then((all) => {
      // nothing came back: keep the cards that are already there
      if (all.length === 0) return;
      const rowContributors = all.filter(
        (contrib) => !footerOverrides[contrib?.login]?.big
      );
      const filteredBigContributors = all
        .filter((contrib) => footerOverrides[contrib?.login]?.big)
        .map((contrib) => {
          const override = footerOverrides[contrib.login];
          return {
            ...override,
            ...contrib,
            name: contrib.name || override.name || contrib.login,
          };
        })
        .sort(byIndex);
      setBigContributors(filteredBigContributors);
      setContributors(rowContributors);
    });
  }, []);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setIsNearScreen(true);
      },
      { rootMargin: LOAD_MARGIN }
    );
    observer.observe(groupRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    // Both boxes are full width, so neither widens as the cards and the
    // avatar row arrive.
    <VStack ref={groupRef} spacing={0} mb={4} width={"100%"} sx={hideInPrint}>
      <Wrap
        spacing={10}
        overflow={"visible"}
        justify={"center"}
        mb={4}
        width={"100%"}
      >
        {bigContributors &&
          bigContributors.map((c) => (
            <WrapItem key={c.login}>
              <VStack
                boxShadow={"0px 0px 8px rgba(111, 19, 29, 0.1)"}
                backgroundColor={"rgba(255,255,255,0.4)"}
                width={250}
                py={8}
                borderRadius={10}
              >
                <Avatar
                  size={"xl"}
                  name={c.name}
                  src={
                    isNearScreen
                      ? avatarUrl(c.avatar_url, BIG_AVATAR_PX)
                      : undefined
                  }
                />
                <Heading fontSize={20}>{c.name}</Heading>
                <Text fontSize={14} fontWeight={300}>
                  {c.role}
                </Text>
                <HStack spacing={4}>
                  {c.linkedin && (
                    <IconButton
                      href={c.linkedin}
                      target={"_blank"}
                      as={"a"}
                      size={"sm"}
                      aria-label={`${c.name} on LinkedIn`}
                      icon={<FaLinkedinIn size={20} />}
                    />
                  )}
                  {c.website && (
                    <IconButton
                      href={c.website}
                      target={"_blank"}
                      as={"a"}
                      size={"sm"}
                      aria-label={`${c.name}'s website`}
                      icon={<FaHome size={20} />}
                    />
                  )}
                  {c.github && (
                    <IconButton
                      href={c.github}
                      target={"_blank"}
                      as={"a"}
                      size={"sm"}
                      aria-label={`${c.name} on GitHub`}
                      icon={<FaGithub size={20} />}
                    />
                  )}
                </HStack>
              </VStack>
            </WrapItem>
          ))}
      </Wrap>

      <Wrap justify={"center"} pb={4}>
        {contributors.map((c) => (
          <GithubAvatar
            key={c.login}
            name={c.name ? `${c.name} (${c.login})` : c.login}
            displayName={c.name || c.login}
            src={
              isNearScreen
                ? avatarUrl(c.avatar_url, SMALL_AVATAR_PX)
                : undefined
            }
            href={c.html_url}
            as={"a"}
            target={"_blank"}
          />
        ))}
      </Wrap>
      <Button
        size={"xs"}
        fontWeight={300}
        variant={"outline"}
        as={"a"}
        target={"_blank"}
        href={"https://github.com/samyok/gophergrades"}
      >
        Contribute on our GitHub
      </Button>
    </VStack>
  );
};

export const Footer = () => {
  return (
    <Box as={"footer"} pt={10} pb={10}>
      <Divider borderColor={"rgba(91,0,19,0.42)"} mb={4} />
      <VStack spacing={4}>
        <ContributorGroup />
        <Text
          textAlign={"center"}
          fontSize={"sm"}
          fontWeight={300}
          color={"gray.600"}
        >
          <Box as={NextLink} href={"/"} _focusVisible={focusRing}>
            Gopher Grades
          </Box>{" "}
          is maintained by{" "}
          <LinkButton
            target={"_blank"}
            href={"/social-coding"}
            fontWeight={500}
          >
            Social Coding
          </LinkButton>{" "}
          with data from Summer 2017 to {latestTerm} provided by the University
          in response to a public records request
        </Text>
        <Text
          textAlign={"center"}
          fontSize={"sm"}
          fontWeight={300}
          color={"gray.600"}
        >
          Not affiliated with the University of Minnesota
        </Text>
        <LinkButton
          color={"gray.900"}
          fontWeight={"300"}
          as={NextLink}
          href={"/privacy"}
        >
          Privacy Policy
        </LinkButton>
      </VStack>
    </Box>
  );
};
