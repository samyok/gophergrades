import assert from "node:assert/strict";
import { test } from "node:test";
import { Page, runEffects } from "./searchHookStandIn.mjs";

test("text typed before the page loads stays in the search box", (t) => {
  // the search and address update the kept text starts wait behind a pause
  t.mock.timers.enable({ apis: ["setTimeout"] });

  // the server's page: an empty box, then someone types before the code loads
  const { inputRef } = Page();
  assert.ok(inputRef, "the hook reads the box it controls");
  inputRef.current = { value: "math 1271" };

  runEffects();
  const { search, pageShown } = Page();
  assert.equal(search, "math 1271");
  assert.equal(pageShown[0], false);
});
