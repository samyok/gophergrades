import assert from "node:assert/strict";
import { test } from "node:test";
import require from "./requireComponent.mjs";

// The repo has no DOM to hydrate into, so the hook runs on stand-ins for the
// three React hooks it uses: state and refs kept by call order, effects run
// after the render the way React runs them once the page has loaded.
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
const router = {
  pathname: "/",
  query: {},
  asPath: "/",
  events: { on: () => {}, off: () => {} },
};
const standIn = (name, exports) => {
  const filename = require.resolve(name);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
standIn("react", hooks);
standIn("next/router", { useRouter: () => router });
const { useSearch } = require("../components/Search/useSearch.jsx");

const Page = () => {
  cell = 0;
  return useSearch();
};
const runEffects = () => {
  effects.splice(0).forEach((effect) => effect());
};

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
