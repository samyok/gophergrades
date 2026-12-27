import { readFileSync } from "node:fs";
import vm from "node:vm";

const script = (name) =>
  readFileSync(
    new URL(`../../chrome-extension/plotter/${name}`, import.meta.url),
    "utf8"
  );

// Runs the plotter content scripts the way the browser does, as plain scripts
// sharing one global scope, on a stub page. `fetch` answers the Schedule
// Builder API and `querySelector` supplies the page's elements.
export const loadPlotter = ({ fetch, querySelector = () => ({}) }) => {
  const context = vm.createContext({
    console: { log: () => {}, debug: () => {} },
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: { get: async () => ({ settings: {} }) },
        onChanged: { addListener: () => {} },
      },
    },
    document: {
      body: { appendChild: () => {} },
      querySelector,
    },
    // main.js takes this from sidebar/sidebar.js
    htmlToElement: () => ({}),
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
    fetch,
  });
  ["apiapi.js", "util.js", "main.js"].forEach((name) =>
    vm.runInContext(script(name), context)
  );
  return context;
};
