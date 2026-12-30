import {
  Heading,
  Link,
  ListItem,
  OrderedList,
  Text,
  UnorderedList,
} from "@chakra-ui/react";
import React from "react";

export const MDXLink = (params) => (
  <Link color={"rgb(91, 0, 19)"} textDecoration={"underline"} {...params} />
);

export function useMDXComponents(components) {
  const chakraComponents = {
    h1: (params) => (
      <Heading
        as={"h1"}
        fontSize={["50px", "55px", "90px"]}
        pt={20}
        pb={10}
        textAlign={["center", "left", "left"]}
        {...params}
      />
    ),
    h2: (params) => <Heading py={2} fontSize={"xl"} {...params} />,
    h3: (params) => <Heading as={"h3"} py={2} fontSize={"lg"} {...params} />,
    h4: (params) => <Heading as={"h4"} py={2} fontSize={"md"} {...params} />,
    p: (params) => <Text py={1} {...params} />,
    ul: (params) => <UnorderedList py={1} {...params} />,
    ol: (params) => <OrderedList py={1} {...params} />,
    li: (params) => <ListItem {...params} />,
    a: MDXLink,
  };
  return { ...components, ...chakraComponents };
}
