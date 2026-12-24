import { useEffect, useRef, useState } from "react";
import debounce from "lodash/debounce";
import { useRouter } from "next/router";
import { getSearchUrl } from "../../lib/searchUrl";

import { createLatestSearch } from "../../lib/latestSearch";
import { firstQueryValue } from "../../lib/queryParam.mjs";

export const useSearch = () => {
  const router = useRouter();
  const query = firstQueryValue(router.query?.q) ?? "";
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
      fetch(getSearchUrl(text))
        .then((r) => r.json())
        .catch(() => null)
        .then(latestSearch.start());
    }, 500)
  ).current;

  const handleChange = (value) => {
    latestSearch.cancel();
    setSearch(value);
    setShowPage(false);
    if (value === "") {
      debouncedShowPage();
      debouncedSearch.cancel();
    } else if (value.trim() === "") {
      setSearchResults(null);
      debouncedShowPage.cancel();
      debouncedSearch.cancel();
    } else {
      setSearchResults(null);
      debouncedShowPage.cancel();
      debouncedSearch(value);
    }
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
