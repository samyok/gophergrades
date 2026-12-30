import { Text } from "@chakra-ui/react";
import MessagePage from "../components/Layout/MessagePage";

export default function ServerError() {
  return (
    <MessagePage
      title={"Something went wrong | Gopher Grades"}
      description={"Gopher Grades could not load this page."}
      heading={"Something went wrong on our end :("}
      message={<Text>Please try again in a moment.</Text>}
    />
  );
}
