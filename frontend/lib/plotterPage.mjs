import { readFileSync } from "node:fs";
import vm from "node:vm";
import { TWIN_CITIES } from "./campus.mjs";

const script = (name) =>
  readFileSync(
    new URL(`../../chrome-extension/plotter/${name}`, import.meta.url),
    "utf8"
  );

// Runs the plotter content scripts the way the browser does, as plain scripts
// sharing one global scope, on a stub page. `fetch` answers the Schedule
// Builder API, `querySelector` supplies the page's elements, `campus` is the
// campus the page is showing and `term` the term sidebar/campus.js published. `pictures.requested` collects the addresses
// of the pictures the scripts load, each loading unless its address contains
// `pictures.broken`.
export const twinCities = { campus: TWIN_CITIES, institution: TWIN_CITIES };
export const loadPlotter = ({
  fetch,
  querySelector = () => ({}),
  campus = twinCities,
  term = "1273",
  pictures = { requested: [] },
}) => {
  const context = vm.createContext({
    console: { log: () => {}, debug: () => {} },
    chrome: {
      runtime: { getURL: (path) => path },
      storage: {
        sync: {
          // the map is not under test here
          get: async () => ({ settings: { "sb:showMapOfClasses": false } }),
        },
        onChanged: { addListener: () => {} },
      },
    },
    document: {
      documentElement: { dataset: { ggTerm: term } },
      querySelector,
    },
    // main.js takes these from sidebar/sidebar.js
    htmlToElement: () => ({ style: {} }),
    getCampus: () => campus,
    Image: function Image() {
      this.decode = async () => {
        pictures.requested.push(this.src);
        if (pictures.broken && this.src.includes(pictures.broken)) {
          throw new Error("The source image cannot be decoded.");
        }
      };
    },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
    fetch,
    URLSearchParams,
  });
  ["../settings.js", "apiapi.js", "util.js", "main.js"].forEach((name) =>
    vm.runInContext(script(name), context)
  );
  return context;
};
