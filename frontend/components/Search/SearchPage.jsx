import React from "react";
import { Box } from "@chakra-ui/react";
import Collapse from "../Collapse";
import PageLayout from "../Layout/PageLayout";
import SearchBar from "./SearchBar";
import SearchResults, { SearchSwapArea } from "./SearchResults";
import { useSearch } from "./useSearch";

// A page under the search bar: typing swaps the page for the results, and
// clearing the search brings it back.
export default function SearchPage({ children, ...pageLayoutProps }) {
  const {
    inputRef,
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  } = useSearch();

  return (
    <PageLayout {...pageLayoutProps} search={showPage ? "" : search}>
      <Box py={8} align={"start"} width={"100%"}>
        <SearchBar inputRef={inputRef} value={search} onChange={handleChange} />
        <SearchSwapArea showPage={showPage} searchResults={searchResults}>
          <SearchResults
            searchResults={searchResults}
            search={search}
            onRetry={() => handleChange(search)}
            pageShown={[showPage, setShowPage]}
          />
          <Collapse
            in={showPage}
            animateOpacity
            style={{
              width: "100%",
              paddingRight: 10,
              paddingLeft: 10,
            }}
          >
            {children}
          </Collapse>
        </SearchSwapArea>
      </Box>
    </PageLayout>
  );
}
