import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-TEST";

const { createElement, useEffect } = require("react");
// eslint-disable-next-line import/no-extraneous-dependencies
const { act, create } = require("react-test-renderer");
const {
  RouterContext,
} = require("next/dist/shared/lib/router-context.shared-runtime");
const { default: mitt } = require("next/dist/shared/lib/mitt");
const { useSearch } = require("../components/Search/useSearch.jsx");

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const visits = [];
const storage = { getItem: () => null, setItem: () => {} };
globalThis.window = {
  navigator: { userAgent: "Mozilla/5.0 Chrome/156.0" },
  performance,
  localStorage: storage,
  sessionStorage: storage,
  location: { href: "https://umn.lol/" },
  history: { state: { key: "entry" } },
  addEventListener: () => {},
  removeEventListener: () => {},
  document: { title: "", referrer: "" },
  fetch: async (url, { body }) => {
    visits.push(JSON.parse(body));
  },
};
globalThis.document = window.document;
globalThis.fetch = () => new Promise(() => {});

const Heading = ({ search }) => {
  useEffect(() => {
    window.document.title = `${search} - Search | Gopher Grades`;
  }, [search]);
  return null;
};
const Page = () => {
  const { inputRef, search } = useSearch();
  inputRef.current = { value: search };
  return createElement(Heading, { search });
};

const events = mitt();
const at = (q) =>
  createElement(
    RouterContext.Provider,
    { value: { pathname: "/", query: { q }, asPath: `/?q=${q}`, events } },
    createElement(Page)
  );

test("a search left for another is counted under its own title", async () => {
  let page;
  await act(() => {
    page = create(at("math"));
  });
  events.emit("routeChangeStart", "/?q=csci");
  await act(() => page.update(at("csci")));
  events.emit("routeChangeStart", "/class/CSCI4041");

  assert.deepEqual(
    visits.map(({ name, title, search_term: term }) => [name, term, title]),
    [
      ["search", "math", "math - Search | Gopher Grades"],
      ["search", "csci", "csci - Search | Gopher Grades"],
    ]
  );
  await act(() => page.unmount());
});
