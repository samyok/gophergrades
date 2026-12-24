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
import { footerOverrides } from "../../lib/config";
import { avatarUrl } from "../../lib/avatarUrl.mjs";
import trackEvent from "../../lib/track";

const getContributors = async () => {
  return fetch("/api/contributors").then((r) => r.json());
};

const SMALL_AVATAR_PX = 48;
const BIG_AVATAR_PX = 96;
// How close the footer gets to the screen before its avatar images load.
const LOAD_MARGIN = "600px";

const GithubAvatar = ({ name, ...props }) => (
  <WrapItem>
    <Tooltip label={name} placement={"top"} hasArrow>
      <Avatar size={"md"} name={name} {...props} />
    </Tooltip>
  </WrapItem>
);

const ContributorGroup = () => {
  const [contributors, setContributors] = useState([]);
  const [bigContributors, setBigContributors] = useState([]);
  const [isNearScreen, setIsNearScreen] = useState(false);
  const groupRef = useRef(null);
  useEffect(() => {
    getContributors().then((c) => {
      const rowContributors = c.data.filter(
        (contrib) => !footerOverrides[contrib?.login]?.big
      );
      const filteredBigContributors = c.data
        .filter((contrib) => footerOverrides[contrib?.login]?.big)
        .map((contrib) => ({
          ...contrib,
          ...footerOverrides[contrib?.login],
        }))
        .sort((a, b) => (a.index > b.index ? 1 : -1));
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
    <VStack ref={groupRef} spacing={0} mb={4}>
      <Wrap spacing={10} overflow={"visible"} justify={"center"} mb={4}>
        {bigContributors &&
          bigContributors.map((c) => (
            <WrapItem>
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
                      onClick={() => {
                        trackEvent(`button.${c.login}.linkedin.click`, {
                          type: "footer",
                        });
                      }}
                      as={"a"}
                      size={"sm"}
                      aria-label={"LinkedIn"}
                      icon={<FaLinkedinIn size={20} />}
                    />
                  )}
                  {c.website && (
                    <IconButton
                      href={c.website}
                      target={"_blank"}
                      onClick={() => {
                        trackEvent(`button.${c.login}.website.click`, {
                          type: "footer",
                        });
                      }}
                      as={"a"}
                      size={"sm"}
                      aria-label={"Website"}
                      icon={<FaHome size={20} />}
                    />
                  )}
                  {c.github && (
                    <IconButton
                      href={c.github}
                      target={"_blank"}
                      onClick={() => {
                        trackEvent(`button.${c.login}.github.click`, {
                          type: "footer",
                        });
                      }}
                      as={"a"}
                      size={"sm"}
                      aria-label={"Github"}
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
            src={
              isNearScreen
                ? avatarUrl(c.avatar_url, SMALL_AVATAR_PX)
                : undefined
            }
            href={c.html_url}
            as={"a"}
            onClick={() => {
              trackEvent(`avatar.${c.login}.click`, {
                type: "footer",
              });
            }}
            target={"_blank"}
            opacity={0.7}
            transitionDuration={"200ms"}
            _hover={{
              opacity: 1,
            }}
          />
        ))}
      </Wrap>
      <Button
        size={"xs"}
        fontWeight={300}
        variant={"outline"}
        as={"a"}
        target={"_blank"}
        onClick={() => {
          trackEvent(`button.github_contribute.click`, {
            type: "footer",
          });
        }}
        href={"https://github.com/samyok/gophergrades"}
      >
        Contribute on our Github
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
          <NextLink href={"/"}>Gopher Grades</NextLink> is maintained by{" "}
          <LinkButton
            target={"_blank"}
            href={"/social-coding"}
            fontWeight={500}
          >
            Social Coding
          </LinkButton>{" "}
          with data from Summer 2017 to Summer 2026 provided by the University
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
          target={"_blank"}
          href={"/privacy"}
        >
          Privacy Policy
        </LinkButton>
      </VStack>
    </Box>
  );
};
