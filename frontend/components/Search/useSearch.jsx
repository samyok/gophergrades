import { useEffect, useRef, useState } from "react";
import debounce from "lodash/debounce";
import { useRouter } from "next/router";

import { isBlankSearch } from "../../lib/blankSearch";
import { createLatestSearch } from "../../lib/latestSearch";

export const useSearch = () => {
  const router = useRouter();
  // Next.js parses a repeated parameter (?q=a&q=b) into an array
  const { q } = router.query ?? {};
  const urlQuery = (Array.isArray(q) ? q[0] : q) ?? "";
  const query = isBlankSearch(urlQuery) ? "" : urlQuery;
  const [search, setSearch] = useState(query ?? "");
  const [searchResults, setSearchResults] = useState(null);
  const [showPage, setShowPage] = useState(!query);
  const latestSearch = useRef(createLatestSearch(setSearchResults)).current;

  const debouncedShowPage = useRef(
    debounce(() => {
      setShowPage(true);
    }, 750)
  ).current;

  const debouncedSearch = useRef(
    debounce((text) => {
      fetch(`/api/search?q=${text}`)
        .then((r) => r.json())
        .catch(() => null)
        .then(latestSearch.start());
    }, 500)
  ).current;

  const handleChange = (value) => {
    latestSearch.cancel();
    if (isBlankSearch(value)) {
      setSearch("");
      debouncedShowPage();
      debouncedSearch.cancel();
      return;
    }
    setSearch(value);
    setShowPage(false);
    setSearchResults(null);
    debouncedShowPage.cancel();
    debouncedSearch(value);
  };

  useEffect(() => {
    if (query) {
      setSearch(query);
      setShowPage(false);
      latestSearch.cancel();
      debouncedSearch(query);
    }
  }, [query]);

  return {
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  };
};
