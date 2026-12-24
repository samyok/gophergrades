import { useEffect, useRef, useState } from "react";
import debounce from "lodash/debounce";
import { useRouter } from "next/router";
import { withSearchQuery } from "../../lib/searchHistory.mjs";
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

  // the search this hook last put in the address, so that only a search
  // arriving from the address (a link, Back or Forward) is run from there
  const addressSearch = useRef(null);

  const writingAddress = useRef(false);

  const debouncedUpdateAddress = useRef(
    debounce((text) => {
      addressSearch.current = text.trim() === "" ? "" : text;
      writingAddress.current = true;
      router
        .replace(
          withSearchQuery(window.location.href, addressSearch.current),
          undefined,
          { shallow: true, scroll: false }
        )
        .finally(() => {
          writingAddress.current = false;
        });
    }, 500)
  ).current;

  // a search still waiting to be written belongs to the address being left,
  // also when this hook stays mounted (same route, or Back to another search)
  useEffect(() => {
    const cancelOnLeave = () => {
      if (!writingAddress.current) debouncedUpdateAddress.cancel();
    };
    router.events.on("routeChangeStart", cancelOnLeave);
    return () => {
      router.events.off("routeChangeStart", cancelOnLeave);
      debouncedUpdateAddress.cancel();
    };
  }, []);

  const handleChange = (value) => {
    latestSearch.cancel();
    setSearch(value);
    debouncedUpdateAddress(value);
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
    if (query === addressSearch.current) return;
    addressSearch.current = query;

    if (query) {
      setSearch(query);
      setSearchResults(null);
      setShowPage(false);
      latestSearch.cancel();
      debouncedSearch(query);
    } else {
      setSearch("");
      setShowPage(true);
      latestSearch.cancel();
      debouncedSearch.cancel();
    }
  }, [query]);

  return {
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  };
};
