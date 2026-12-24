import { useEffect, useRef, useState } from "react";
import debounce from "lodash/debounce";
import { useRouter } from "next/router";
import { getSearchUrl } from "../../lib/searchUrl";

import { isBlankSearch } from "../../lib/blankSearch";
import { createLatestSearch } from "../../lib/latestSearch";
import { firstQueryValue } from "../../lib/queryParam.mjs";

export const useSearch = () => {
  const router = useRouter();
  const urlQuery = firstQueryValue(router.query?.q) ?? "";
  const query = isBlankSearch(urlQuery) ? "" : urlQuery;
  const [search, setSearch] = useState(query ?? "");
  const [searchResults, setSearchResults] = useState(null);
  const [showPage, setShowPage] = useState(!query);
  const latestSearch = useRef(createLatestSearch(setSearchResults)).current;

  const debouncedSearch = useRef(
    debounce((text) => {
      fetch(getSearchUrl(text))
        .then((r) => r.json())
        .catch(() => null)
        .then(latestSearch.start());
    }, 500)
  ).current;

  const handleChange = (value) => {
    latestSearch.cancel();
    if (isBlankSearch(value)) {
      setSearch("");
      setShowPage(true);
      debouncedSearch.cancel();
      return;
    }
    setSearch(value);
    setShowPage(false);
    setSearchResults(null);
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
