import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Page,
  emit,
  router,
  runEffects,
  searchesCounted,
} from "./searchHookStandIn.mjs";

const TYPING_PAUSE_MS = 500;

test("a search typed with pauses and seen again on Back counts once", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  // the address written after a pause is in place before the next key
  const pause = async () => {
    t.mock.timers.tick(TYPING_PAUSE_MS);
    await new Promise(setImmediate);
  };

  const type = async (typed) => {
    Page().handleChange(typed);
    await pause();
  };

  Page();
  runEffects();
  // "csci 4041", stopping to look at the results four times
  await type("cs");
  await type("csci");
  await type("csci 40");
  await type("csci 4041");
  assert.deepEqual(searchesCounted, [], "not while the visitor is typing");

  // opens a class from the results
  emit("routeChangeStart", "/class/CSCI4041");
  assert.deepEqual(searchesCounted, ["csci 4041"]);

  // Back to the results, then away again
  emit("routeChangeStart", "/?q=csci+4041");
  router.query = { q: "csci 4041" };
  router.asPath = "/?q=csci+4041";
  Page();
  runEffects();
  await pause();
  // Enter in the box asks for the same results again
  await type("csci 4041");
  emit("pagehide");
  assert.deepEqual(searchesCounted, ["csci 4041"]);

  // the same text searched afresh is another search
  Page().handleChange("");
  await type("csci 4041");
  emit("pagehide");
  assert.deepEqual(searchesCounted, ["csci 4041", "csci 4041"]);

  // results read, then the box cleared for the next search
  await type("math 1271");
  Page().handleChange("");
  assert.deepEqual(searchesCounted.at(-1), "math 1271");

  // a result opened while the address of the search is still being written
  router.replace = () => new Promise(() => {});
  await type("csci 4041 honors");
  emit("routeChangeStart", "/?q=csci+4041+honors");
  assert.deepEqual(searchesCounted.length, 3, "the hook's own address write");
  emit("routeChangeStart", "/class/CSCI4041");
  assert.deepEqual(searchesCounted.at(-1), "csci 4041 honors");
});
