import assert from "node:assert/strict";
import { test } from "node:test";
import { DATA_CACHE_CONTROL, cacheSuccessfulPage } from "./cacheControl.mjs";

const cacheHeaderFor = async (result) => {
  const headers = new Map();
  const res = { setHeader: (name, value) => headers.set(name, value) };
  const returned = await cacheSuccessfulPage(async () => result)({ res });
  assert.equal(returned, result);
  return headers.get("Cache-Control");
};

test("a page that renders is cached", async () => {
  assert.equal(
    await cacheHeaderFor({ props: { classData: {} } }),
    DATA_CACHE_CONTROL
  );
});

test("a redirect for an unknown URL is not cached", async () => {
  assert.equal(
    await cacheHeaderFor({
      redirect: { destination: "/?q=NOPE9999", permanent: false },
    }),
    undefined
  );
});

test("a not-found answer is not cached", async () => {
  assert.equal(await cacheHeaderFor({ notFound: true }), undefined);
});

test("the page receives the request context", async () => {
  const context = {
    res: { setHeader: () => {} },
    params: { deptCode: "CSCI" },
  };
  let received;
  await cacheSuccessfulPage(async (ctx) => {
    received = ctx;
    return { props: {} };
  })(context);
  assert.equal(received, context);
});
