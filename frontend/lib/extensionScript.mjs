import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(
    new URL(`../../chrome-extension/${path}`, import.meta.url),
    "utf8"
  );

// The source of an extension script as the browser runs it: after settings.js,
// which the manifest and the popup page load ahead of every script that reads
// the settings.
export const readExtensionScript = (path) =>
  `${read("settings.js")}\n${read(path)}`;

// The IntersectionObserver of a stub page with nothing on screen, where the
// script's wait for a grade frame's page never starts.
export function OffScreenObserver() {
  this.observe = () => {};
  this.unobserve = () => {};
}
