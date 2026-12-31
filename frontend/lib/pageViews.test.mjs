import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-TEST";

const { createElement, Fragment, useEffect } = require("react");
// eslint-disable-next-line import/no-extraneous-dependencies
const { act, create } = require("react-test-renderer");
const {
  RouterContext,
} = require("next/dist/shared/lib/router-context.shared-runtime");
const { default: mitt } = require("next/dist/shared/lib/mitt");
const { default: PageViews } = require("../components/PageViews.jsx");
const { useSearch } = require("../components/Search/useSearch.jsx");

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const requests = [];
const pageEvents = mitt();
const storage = { getItem: () => null, setItem: () => {} };
globalThis.window = {
  navigator: { userAgent: "Mozilla/5.0 Chrome/156.0" },
  performance,
  localStorage: storage,
  sessionStorage: storage,
  location: { href: "https://umn.lol/" },
  document: {
    title: "",
    referrer: "",
    visibilityState: "visible",
    hasFocus: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  addEventListener: pageEvents.on,
  removeEventListener: pageEvents.off,
  fetch: async (url, { body }) => {
    requests.push(JSON.parse(body));
  },
};
globalThis.fetch = async () => ({ json: () => null });

const Page = ({ title }) => {
  useEffect(() => {
    window.document.title = title;
  }, [title]);
  return null;
};

const SearchPage = ({ title }) => {
  const {
    search,
    pageShown: [showPage],
  } = useSearch();
  return createElement(Page, {
    title: showPage ? title : `${search} - Search | Gopher Grades`,
  });
};

const events = mitt();
const router = { events, isReady: true, pathname: "/", query: {}, asPath: "/" };
const app = (title, { page = Page, address = {} } = {}) =>
  createElement(
    RouterContext.Provider,
    { value: { ...router, ...address } },
    createElement(
      Fragment,
      null,
      createElement(page, { title }),
      createElement(PageViews)
    )
  );

const views = () =>
  requests
    .splice(0)
    .map(({ location, title, referrer }) => ({ location, title, referrer }));

test("each page is counted once, under its own title", async () => {
  let page;
  await act(() => {
    page = create(app("Gopher Grades"));
  });
  assert.deepEqual(views(), [
    { location: "https://umn.lol/", title: "Gopher Grades", referrer: "" },
  ]);

  await act(() => {
    window.location.href = "https://umn.lol/?q=csci";
    events.emit("routeChangeComplete", "/?q=csci", { shallow: true });
  });
  assert.deepEqual(views(), []);

  await act(() => {
    page.update(app("CSCI 4041 | Gopher Grades"));
    window.location.href = "https://umn.lol/class/CSCI4041";
    events.emit("routeChangeComplete", "/class/CSCI4041", { shallow: false });
  });
  assert.deepEqual(views(), [
    {
      location: "https://umn.lol/class/CSCI4041",
      title: "CSCI 4041 | Gopher Grades",
      referrer: "https://umn.lol/?q=csci",
    },
  ]);
  await act(() => page.unmount());
});

test("a search link is counted under its search, not the page's title", async () => {
  window.location.href = "https://umn.lol/?q=csci";
  let page;
  // the home page is prerendered, so the router gets its query after hydration
  await act(() => {
    page = create(
      app("Gopher Grades", { page: SearchPage, address: { isReady: false } })
    );
  });
  assert.deepEqual(views(), []);

  await act(() => {
    page.update(
      app("Gopher Grades", {
        page: SearchPage,
        address: { query: { q: "csci" }, asPath: "/?q=csci" },
      })
    );
  });
  assert.deepEqual(views(), [
    {
      location: "https://umn.lol/?q=csci",
      title: "csci - Search | Gopher Grades",
      referrer: "",
    },
  ]);
  await act(() => page.unmount());
});

test("so is a search kept in the hash of a class page", async () => {
  window.location.href = "https://umn.lol/class/CSCI4041#q=math";
  let page;
  await act(() => {
    page = create(
      app("CSCI 4041 | Gopher Grades", {
        page: SearchPage,
        address: {
          pathname: "/class/[classCode]",
          asPath: "/class/CSCI4041#q=math",
        },
      })
    );
  });
  assert.deepEqual(views(), [
    {
      location: "https://umn.lol/class/CSCI4041#q=math",
      title: "math - Search | Gopher Grades",
      referrer: "",
    },
  ]);
  await act(() => page.unmount());
});

test("leaving before the search shows still counts the page, once", async () => {
  window.location.href = "https://umn.lol/?q=csci";
  let page;
  await act(() => {
    page = create(app("Gopher Grades", { address: { isReady: false } }));
  });
  await act(() => pageEvents.emit("pagehide", { type: "pagehide" }));
  assert.deepEqual(views(), [
    {
      location: "https://umn.lol/?q=csci",
      title: "Gopher Grades",
      referrer: "",
    },
  ]);

  // Back can bring the page up again where it stopped
  await act(() => page.update(app("Gopher Grades")));
  await act(() => pageEvents.emit("pagehide", { type: "pagehide" }));
  assert.deepEqual(views(), []);
  await act(() => page.unmount());
});
