import assert from "node:assert/strict";
import { test } from "node:test";
import { reporterFromMessage } from "./reporterFromMessage.mjs";

const scheduleBuilder = { name: "Schedule Builder window" };
const fromExtension = (data) => ({
  source: scheduleBuilder,
  origin: "https://schedulebuilder.umn.edu",
  data,
});
const reporter = (event) => reporterFromMessage(event, scheduleBuilder);

test("the extension's answer names the reporter", () => {
  assert.equal(reporter(fromExtension({ email: "goldy" })), "goldy");
  assert.equal(
    reporter({
      ...fromExtension({ email: "goldy" }),
      origin: "https://dev.schedulebuilder.umn.edu",
    }),
    "goldy"
  );
});

test("an answer without an internet ID names nobody", () => {
  [
    { email: undefined },
    { email: "" },
    { email: 42 },
    {},
    null,
    "text",
  ].forEach((data) => assert.equal(reporter(fromExtension(data)), null));
});

test("a message from any other window names nobody", () => {
  assert.equal(
    reporter({ ...fromExtension({ email: "anyone" }), source: {} }),
    null
  );
});

test("a message from a page that is not Schedule Builder names nobody", () => {
  [
    "https://evil.example",
    "https://schedulebuilder.umn.edu.evil.example",
    "https://evilschedulebuilder.umn.edu",
    "http://schedulebuilder.umn.edu",
  ].forEach((origin) =>
    assert.equal(
      reporter({ ...fromExtension({ email: "anyone" }), origin }),
      null
    )
  );
});
