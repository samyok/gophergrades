import assert from "node:assert/strict";
import { test } from "node:test";
import { avatarUrl } from "./avatarUrl.mjs";

test("an avatar is requested at twice the size it is shown", () => {
  assert.equal(
    avatarUrl("https://avatars.githubusercontent.com/u/23159019?v=4", 48),
    "https://avatars.githubusercontent.com/u/23159019?v=4&s=96"
  );
  assert.equal(
    avatarUrl("https://avatars.githubusercontent.com/u/23159019?v=4", 96),
    "https://avatars.githubusercontent.com/u/23159019?v=4&s=192"
  );
});

test("a size already on the URL is replaced, not repeated", () => {
  assert.equal(
    avatarUrl("https://avatars.githubusercontent.com/u/1?s=460&v=4", 48),
    "https://avatars.githubusercontent.com/u/1?s=96&v=4"
  );
});

test("a contributor without an avatar keeps the initials fallback", () => {
  assert.equal(avatarUrl(undefined, 48), undefined);
});
