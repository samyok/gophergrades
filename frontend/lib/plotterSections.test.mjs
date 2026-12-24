import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("../../chrome-extension/plotter/apiapi.js", import.meta.url),
  "utf8"
);

const meeting = {
  start_time: 32700,
  end_time: 35700,
  sunday: false,
  monday: true,
  tuesday: false,
  wednesday: true,
  thursday: false,
  friday: false,
  saturday: false,
};

// apiapi.js is a plain content script, so load it the way the browser does.
const loadApi = (sections) => {
  const context = vm.createContext({
    fetch: async () => ({ json: async () => sections }),
  });
  vm.runInContext(source, context);
  // declared with class, so it is not a property of the context
  return vm.runInContext("SBAPI", context);
};

test("a section's first meeting gives its days and times", async () => {
  const api = loadApi([{ id: 101, meetings: [meeting] }]);
  const [section] = await api.fetchSectionInformation([101], 1273);

  assert.equal(section.startTime, 32700);
  assert.equal(section.endTime, 35700);
  assert.deepEqual(
    [...section.days],
    [true, false, true, false, false, false, false]
  );
});

test("a section with no meeting time does not break the others", async () => {
  const api = loadApi([
    { id: 101, meetings: [meeting] },
    { id: 103, meetings: [] },
  ]);
  const [withMeeting, withoutMeeting] = await api.fetchSectionInformation(
    [101, 103],
    1273
  );

  assert.equal(withMeeting.startTime, 32700);
  assert.equal(withoutMeeting.id, 103);
  assert.ok(withoutMeeting.days.every((day) => !day));
});
