// The repo has no DOM to hydrate into, so `useSearch` runs on stand-ins for
// the three React hooks it uses: state and refs kept by call order, effects
// run after the render the way React runs them once the page has loaded.
import require from "./requireComponent.mjs";

const cells = [];
let cell = 0;
const effects = [];
const keep = (initial) => {
  if (cell === cells.length) cells.push(initial());
  cell += 1;
  return cell - 1;
};
const hooks = {
  useState: (initial) => {
    const at = keep(() => initial);
    return [
      cells[at],
      (value) => {
        cells[at] = value;
      },
    ];
  },
  useRef: (initial) => cells[keep(() => ({ current: initial }))],
  useEffect: (effect, deps) => {
    const at = keep(() => null);
    const before = cells[at];
    if (before && deps?.every((dep, i) => Object.is(dep, before[i]))) return;
    cells[at] = deps;
    effects.push(effect);
  },
};

const listeners = new Map();
/** Tells the hook what the router or the window tells it, e.g. "pagehide". */
export const emit = (event) => listeners.get(event)?.();
const listen = (event, listener) => listeners.set(event, listener);
const ignore = (event) => listeners.delete(event);

const stored = new Map();

export const router = {
  pathname: "/",
  query: {},
  asPath: "/",
  events: { on: listen, off: ignore },
  replace: () => Promise.resolve(true),
};
globalThis.window = {
  location: { href: "https://umn.lol/" },
  history: { state: { key: "entry" } },
  sessionStorage: {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: (key) => stored.delete(key),
  },
  addEventListener: listen,
  removeEventListener: ignore,
};
globalThis.fetch = () => Promise.resolve({ json: () => null });

/** The `search` events the hook sent, as their search terms. */
export const searchesCounted = [];

const standIn = (name, exports) => {
  const filename = require.resolve(name);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
standIn("react", hooks);
standIn("next/router", { useRouter: () => router });
standIn("./analytics.mjs", {
  sendVisit: (name, params) => {
    if (name === "search") searchesCounted.push(params.search_term);
  },
});
const { useSearch } = require("../components/Search/useSearch.jsx");

export const Page = () => {
  cell = 0;
  return useSearch();
};
export const runEffects = () => {
  effects.splice(0).forEach((effect) => effect());
};
