import { useEffect, useRef, useState } from "react";
import debounce from "lodash/debounce";
import { useRouter } from "next/router";
import {
  searchInHash,
  searchInQuery,
  withSearchQuery,
} from "../../lib/searchHistory.mjs";
import { takeSearchLinkRequest } from "../../lib/searchLinkRequest.mjs";
import { getSearchUrl } from "../../lib/searchUrl";
import { sendVisit } from "../../lib/analytics.mjs";
import { createSearchVisit } from "../../lib/searchVisit.mjs";

import { isBlankSearch } from "../../lib/blankSearch.mjs";
import { createLatestSearch } from "../../lib/latestSearch";
import { firstQueryValue } from "../../lib/queryParam.mjs";

// kept with the page rather than the hook, which is mounted again on Back
const searchVisit = createSearchVisit((text) =>
  sendVisit("search", { search_term: text })
);

export const useSearch = () => {
  const router = useRouter();
  // the server never sees the hash, so it is read only once hydrated
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const inQuery = searchInQuery(router.pathname);
  let urlQuery = "";
  if (inQuery) urlQuery = firstQueryValue(router.query?.q) ?? "";
  else if (hydrated) urlQuery = searchInHash(router.asPath);
  const query = isBlankSearch(urlQuery) ? "" : urlQuery;
  const [search, setSearch] = useState(query ?? "");
  const [searchResults, setSearchResults] = useState(null);
  const [showPage, setShowPage] = useState(!query);
  const latestSearch = useRef(createLatestSearch(setSearchResults)).current;

  const runSearch = useRef((text) => {
    searchVisit.shown(text);
    const url = getSearchUrl(text);
    // a search link's results were asked for before this code loaded
    const body =
      takeSearchLinkRequest(url) ??
      fetch(url)
        .then((r) => r.json())
        .catch(() => null);
    body.then(latestSearch.start());
  }).current;

  // typing waits for a pause; a search from the address is already complete
  const debouncedSearch = useRef(debounce(runSearch, 500)).current;

  // the search this hook last put in the address, so that only a search
  // arriving from the address (a link, Back or Forward) is run from there
  const addressSearch = useRef(null);

  const writingAddress = useRef(false);

  const debouncedUpdateAddress = useRef(
    debounce((text) => {
      addressSearch.current = isBlankSearch(text) ? "" : text;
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
      if (writingAddress.current) return;
      searchVisit.settle();
      debouncedUpdateAddress.cancel();
      // what is typed may not be in the address yet: read it again on arrival
      addressSearch.current = null;
    };
    router.events.on("routeChangeStart", cancelOnLeave);
    router.events.on("hashChangeStart", cancelOnLeave);
    // closing the tab or following a link out of the site
    window.addEventListener("pagehide", searchVisit.settle);
    return () => {
      router.events.off("routeChangeStart", cancelOnLeave);
      router.events.off("hashChangeStart", cancelOnLeave);
      window.removeEventListener("pagehide", searchVisit.settle);
      debouncedUpdateAddress.cancel();
    };
  }, [debouncedUpdateAddress, router.events]);

  const handleChange = (value) => {
    latestSearch.cancel();
    debouncedUpdateAddress(value);
    if (isBlankSearch(value)) {
      setSearch("");
      setShowPage(true);
      debouncedSearch.cancel();
      searchVisit.cleared();
      return;
    }
    setSearch(value);
    setShowPage(false);
    setSearchResults(null);
    debouncedSearch(value);
  };

  useEffect(() => {
    if (query === addressSearch.current) return;
    addressSearch.current = query;
    // the address wins over text adopted from before the page loaded
    debouncedUpdateAddress.cancel();

    if (query) {
      setSearch(query);
      setSearchResults(null);
      setShowPage(false);
      latestSearch.cancel();
      debouncedSearch.cancel();
      runSearch(query);
    } else {
      setSearch("");
      setShowPage(true);
      latestSearch.cancel();
      debouncedSearch.cancel();
    }
  }, [
    query,
    router.asPath,
    debouncedSearch,
    debouncedUpdateAddress,
    latestSearch,
    runSearch,
  ]);

  // The box is usable as soon as the server's page paints: what was typed in
  // it before this code loaded is a search like any other, not text to erase.
  const inputRef = useRef(null);
  useEffect(() => {
    const typed = inputRef.current?.value ?? "";
    if (typed !== search) handleChange(typed);
    // only on arrival: after that, typing reaches handleChange by itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    inputRef,
    search,
    searchResults,
    pageShown: [showPage, setShowPage],
    handleChange,
  };
};
