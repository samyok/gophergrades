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

  Page();
  runEffects();
  // "csci 4041", stopping to look at the results four times
  await ["cs", "csci", "csci 40", "csci 4041"].reduce(
    (typing, typed) =>
      typing.then(() => {
        Page().handleChange(typed);
        return pause();
      }),
    Promise.resolve()
  );
  assert.deepEqual(searchesCounted, [], "not while the visitor is typing");

  // opens a class from the results
  emit("routeChangeStart");
  assert.deepEqual(searchesCounted, ["csci 4041"]);

  // Back to the results, then away again
  emit("routeChangeStart");
  router.query = { q: "csci 4041" };
  router.asPath = "/?q=csci+4041";
  Page();
  runEffects();
  await pause();
  emit("pagehide");
  assert.deepEqual(searchesCounted, ["csci 4041"]);

  // the same text searched afresh is another search
  Page().handleChange("");
  Page().handleChange("csci 4041");
  await pause();
  emit("pagehide");
  assert.deepEqual(searchesCounted, ["csci 4041", "csci 4041"]);
});
