import assert from "node:assert/strict";
import { test } from "node:test";
import { readability } from "@chakra-ui/theme-tools";
import { initials, placeholderColors } from "./avatarPlaceholder.mjs";

test("initials are the first letters of the first and last word", () => {
  assert.equal(initials("William Walker"), "WW");
  assert.equal(initials("Mary Jane  Watson "), "MW");
});

test("a single word gives one initial", () => {
  assert.equal(initials("doggu"), "d");
});

test("an initial outside the basic plane stays whole", () => {
  assert.equal(initials("𝒜lex Smith"), "𝒜S");
});

test("the placeholder keeps the name's own colour, softened", () => {
  // Chakra gives this name #293205, a dark olive
  assert.deepEqual(placeholderColors("Cooper (cooper518)"), {
    background: "#697050",
    color: "white",
  });
});

test("a pale placeholder gets black text", () => {
  assert.equal(placeholderColors("Eshaan Jay (EshaanJay)").color, "black");
});

test("the text passes small-text contrast on any placeholder", () => {
  for (let i = 0; i < 2000; i += 1) {
    const { background, color } = placeholderColors(
      `Contributor ${i} (login${i * 7919})`
    );
    const contrast = readability(background, color);
    assert.ok(contrast >= 4.5, `${background}: ${contrast}`);
  }
});
