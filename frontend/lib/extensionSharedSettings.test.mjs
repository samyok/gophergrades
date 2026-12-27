import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const EXTENSION = new URL("../../chrome-extension/", import.meta.url);
const read = (path) => readFileSync(new URL(path, EXTENSION), "utf8");

const manifest = JSON.parse(read("manifest.json"));
const SETTINGS = "settings.js";

test("the settings and their defaults are listed in one script", () => {
  const lists = readdirSync(EXTENSION, { recursive: true })
    .filter((path) => path.endsWith(".js") && !path.includes("node_modules"))
    .filter((path) => /\bdefaultSettings\s*=/.test(read(path)));
  assert.deepEqual(lists, [SETTINGS]);
});

// Content scripts on one page share a scope, so the shared script must load
// once per page, ahead of the scripts that read it.
test("every content script that reads the settings loads after the shared script", () => {
  const entries = manifest.content_scripts;
  const shared = entries.filter(({ js }) => js?.includes(SETTINGS));
  assert.equal(shared.length, 1);

  const readers = entries.filter(({ js = [] }) =>
    js.some((path) => read(path).includes("withDefaultSettings("))
  );
  assert.equal(readers.length, 3);
  readers.forEach((reader) => {
    assert.ok(entries.indexOf(shared[0]) < entries.indexOf(reader));
    reader.matches.forEach((match) =>
      assert.ok(shared[0].matches.includes(match), match)
    );
  });
});

test("the popup loads the shared script before its own", () => {
  const scripts = [
    ...read("frontend/popup/popup.html").matchAll(/<script src="([^"]+)"/g),
  ].map(([, src]) => src);
  assert.deepEqual(scripts, [`../../${SETTINGS}`, "popup.js"]);
});
