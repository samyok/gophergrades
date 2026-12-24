import { useEffect, useRef, useState } from "react";
import debounce from "lodash/debounce";
import { useRouter } from "next/router";
import { withSearchQuery } from "../../lib/searchHistory.mjs";

export const useSearch = () => {
  const router = useRouter();
  const query = router.query?.q ?? "";
  const [search, setSearch] = useState(query ?? "");
  const [searchResults, setSearchResults] = useState(null);
  const [showPage, setShowPage] = useState(!query);

  const debouncedShowPage = useRef(
    debounce(() => {
      setShowPage(true);
    }, 750)
  ).current;

  const debouncedSearch = useRef(
    debounce((text) => {
      fetch(`/api/search?q=${text}`)
        .then((r) => r.json())
        .then((data) => setSearchResults(data));
    }, 500)
  ).current;

  // the search this hook last put in the address, so that only a search
  // arriving from the address (a link, Back or Forward) is run from there
  const addressSearch = useRef(null);

  const debouncedUpdateAddress = useRef(
    debounce((text) => {
      addressSearch.current = text.trim() === "" ? "" : text;
      router.replace(
        withSearchQuery(window.location.href, addressSearch.current),
        undefined,
        { shallow: true, scroll: false }
      );
    }, 500)
  ).current;

  useEffect(() => () => debouncedUpdateAddress.cancel(), []);

  const handleChange = (value) => {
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
      setShowPage(false);
      debouncedSearch(query);
    } else {
      setSearch("");
      setShowPage(true);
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
