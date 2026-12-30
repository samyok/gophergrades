import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const EXTENSION = new URL("../../chrome-extension/", import.meta.url);

const manifest = JSON.parse(
  readFileSync(new URL("manifest.json", EXTENSION), "utf8")
);

const extensionScripts = readdirSync(EXTENSION, { recursive: true })
  .filter((path) => path.endsWith(".js") && !/vendor|node_modules/.test(path))
  .map((path) => [path, readFileSync(new URL(path, EXTENSION), "utf8")]);

// Google sign-in is only used to write the class schedule to Google Calendar,
// so the extension asks for calendar access and nothing about the account.
test("the extension only asks Google for calendar access", () => {
  assert.deepEqual(manifest.oauth2.scopes, [
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/calendar.events",
  ]);
  assert.deepEqual(manifest.permissions, ["storage", "identity"]);
});

test("no extension script reads the Google account's email or profile", () => {
  const readers = extensionScripts
    .filter(([, source]) =>
      /getProfileUserInfo|userinfo|people\.googleapis/.test(source)
    )
    .map(([path]) => path);
  assert.deepEqual(readers, []);
});

test("every Google API the extension calls is a Calendar API", () => {
  const hosts = extensionScripts.flatMap(([, source]) =>
    [...source.matchAll(/https:\/\/[\w.-]*googleapis\.com\/[\w-]+/g)].map(
      ([url]) => url
    )
  );
  assert.ok(hosts.length > 0);
  assert.deepEqual(
    [...new Set(hosts)],
    ["https://www.googleapis.com/calendar"]
  );
});

// The stylesheet only hides Gopher Grades' own install banner, which no page
// outside umn.lol has.
test("the install banner stylesheet is only injected into umn.lol", () => {
  const entry = manifest.content_scripts.find(({ css = [] }) =>
    css.includes("umn.lol/clearExtensionBanner.css")
  );
  assert.deepEqual(entry.matches, ["https://*.umn.lol/*"]);
});
