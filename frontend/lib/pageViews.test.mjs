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

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const requests = [];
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
  addEventListener: () => {},
  removeEventListener: () => {},
  fetch: async (url, { body }) => {
    requests.push(JSON.parse(body));
  },
};

const Page = ({ title }) => {
  useEffect(() => {
    window.document.title = title;
  }, [title]);
  return null;
};

const events = mitt();
const router = { events };
const app = (title) =>
  createElement(
    RouterContext.Provider,
    { value: router },
    createElement(
      Fragment,
      null,
      createElement(Page, { title }),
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
