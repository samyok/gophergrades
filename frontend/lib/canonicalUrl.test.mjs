import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalUrl, pageUrl } from "./canonicalUrl.mjs";

test("a page gets its own umn.lol URL", () => {
  assert.equal(canonicalUrl("/privacy"), "https://umn.lol/privacy");
  assert.equal(canonicalUrl("/"), "https://umn.lol/");
});

test("query strings and fragments are not part of the canonical URL", () => {
  assert.equal(canonicalUrl("/?q=csci"), "https://umn.lol/");
  assert.equal(
    canonicalUrl("/privacy?utm_source=x#top"),
    "https://umn.lol/privacy"
  );
});

test("the not-found page has no canonical URL", () => {
  assert.equal(pageUrl({ pathname: "/404", asPath: "/nope" }), null);
  assert.equal(pageUrl({ pathname: "/404", asPath: "/404" }), null);
  assert.equal(
    pageUrl({ pathname: "/privacy", asPath: "/privacy?utm_source=x" }),
    "https://umn.lol/privacy"
  );
});

test("the server error page has no canonical URL", () => {
  assert.equal(pageUrl({ pathname: "/500", asPath: "/class/CSCI2041" }), null);
  assert.equal(pageUrl({ pathname: "/500", asPath: "/500" }), null);
});

const shareImageUrlOn = async (env) => {
  Object.assign(process.env, {
    NEXT_PUBLIC_VERCEL_ENV: "",
    NEXT_PUBLIC_VERCEL_URL: "",
    ...env,
  });
  const { shareImageUrl } = await import(
    `./canonicalUrl.mjs?env=${JSON.stringify(env)}`
  );
  return shareImageUrl("/api/image/class/CSCI2011");
};

test("production share images use the site's own address", async () => {
  assert.equal(
    await shareImageUrlOn({
      NEXT_PUBLIC_VERCEL_ENV: "production",
      NEXT_PUBLIC_VERCEL_URL: "gophergrades-abc123.vercel.app",
    }),
    "https://umn.lol/api/image/class/CSCI2011"
  );
});

test("a preview deployment serves its own share images", async () => {
  assert.equal(
    await shareImageUrlOn({
      NEXT_PUBLIC_VERCEL_ENV: "preview",
      NEXT_PUBLIC_VERCEL_URL: "gophergrades-abc123.vercel.app",
    }),
    "https://gophergrades-abc123.vercel.app/api/image/class/CSCI2011"
  );
});

test("outside Vercel share images use the site's own address", async () => {
  assert.equal(
    await shareImageUrlOn({}),
    "https://umn.lol/api/image/class/CSCI2011"
  );
});
