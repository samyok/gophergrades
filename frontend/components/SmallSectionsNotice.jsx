import React from "react";
import MessagePage from "./Layout/MessagePage";

/**
 * What the extension's frame shows in place of a grade card for a class, or
 * an instructor in it, that only ran in sections too small to have grades.
 * It is not a mistake, so unlike the 404 page it offers no report button.
 */
const SmallSectionsNotice = ({ instructor, ...props }) => (
  <MessagePage
    {...props}
    heading={
      instructor ? `No grades for ${instructor}` : "No grades for this class"
    }
    message={`Every section of this class${
      instructor ? ` taught by ${instructor}` : ""
    } had fewer than 10 students. The University does not release grades for sections this small.`}
  />
);

export default SmallSectionsNotice;
