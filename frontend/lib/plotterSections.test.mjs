import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("../../chrome-extension/plotter/apiapi.js", import.meta.url),
  "utf8"
);

const mainSource = readFileSync(
  new URL("../../chrome-extension/plotter/main.js", import.meta.url),
  "utf8"
);
const utilSource = readFileSync(
  new URL("../../chrome-extension/plotter/util.js", import.meta.url),
  "utf8"
);

const noDays = {
  sunday: false,
  monday: false,
  tuesday: false,
  wednesday: false,
  thursday: false,
  friday: false,
  saturday: false,
};

// meetings as returned by the Schedule Builder sections API, fall 2026
const semester = { start_date: 1788843600000, end_date: 1797400800000 };
const meeting = {
  ...noDays,
  ...semester,
  monday: true,
  wednesday: true,
  start_time: 32700,
  end_time: 35700,
  room: { building: "Lind Hall" },
};
// MATH 4242-030: a lecture on Mon/Wed/Fri plus one on Thursday elsewhere
const lectureWithSecondDay = {
  id: 23232,
  meetings: [
    {
      ...noDays,
      ...semester,
      monday: true,
      wednesday: true,
      friday: true,
      start_time: 44400,
      end_time: 47400,
      room: { building: "John T. Tate Hall" },
    },
    {
      ...noDays,
      ...semester,
      thursday: true,
      start_time: 44400,
      end_time: 47400,
      room: { building: "Molecular Cellular Biology" },
    },
  ],
};
// CSCI 4041-011: a discussion on Thursday afternoon
const thursdayDiscussion = {
  id: 23622,
  meetings: [
    {
      ...noDays,
      ...semester,
      thursday: true,
      start_time: 56100,
      end_time: 59100,
      room: { building: "Lind Hall" },
    },
  ],
};
// a lecture on Mon/Wed/Fri with two one-off Thursday exams, as STAT 3011-001 has
const exam = {
  ...noDays,
  thursday: true,
  start_time: 61200,
  end_time: 66600,
  room: { building: "" },
};
const lectureWithExams = {
  id: 16060,
  meetings: [
    {
      ...noDays,
      ...semester,
      monday: true,
      wednesday: true,
      friday: true,
      start_time: 32700,
      end_time: 35700,
      room: { building: "Willey Hall" },
    },
    { ...exam, start_date: 1792645200000, end_date: 1792645200000 },
    { ...exam, start_date: 1795068000000, end_date: 1795068000000 },
  ],
};

// the plotter files are plain content scripts, so load them the way the
// browser does.
const loadApi = (sections) => {
  const context = vm.createContext({
    fetch: async () => ({ json: async () => sections }),
  });
  vm.runInContext(source, context);
  // declared with class, so it is not a property of the context
  return vm.runInContext("SBAPI", context);
};

// the stops the map draws for a day, for a schedule of these API sections
// whose page rows each list the section's first building
const stopsOn = async (day, sections) => {
  const context = vm.createContext({
    fetch: async () => ({ json: async () => sections }),
    console: { log() {}, debug() {} },
    chrome: {
      storage: { sync: { get: async () => ({ settings: {} }) } },
      runtime: { getURL: (path) => path },
    },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
    htmlToElement: () => ({}),
    document: { body: { appendChild: () => {} } },
    ids: sections.map((section) => section.id),
    firstBuildings: sections.map(
      (section) => section.meetings[0].room.building
    ),
    day,
  });
  [source, utilSource, mainSource].forEach((script) =>
    vm.runInContext(script, context)
  );
  const stops = await vm.runInContext(
    `SBAPI.fetchSectionInformation(ids, 1269).then((sectionData) =>
      getDaySections(
        ids.map((id, i) => new PlotterSection(
          id,
          locations.find((loc) => loc.location === firstBuildings[i]),
          "red"
        )),
        sectionData,
        day
      ))`,
    context
  );
  return stops.map((stop) => [stop.id, stop.location.location]);
};

test("a section's meeting gives its days and times", async () => {
  const api = loadApi([{ id: 101, meetings: [meeting] }]);
  const [section] = await api.fetchSectionInformation([101], 1273);

  assert.equal(section.meetings.length, 1);
  assert.equal(section.meetings[0].startTime, 32700);
  assert.equal(section.meetings[0].endTime, 35700);
  assert.deepEqual(
    [...section.meetings[0].days],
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

  assert.equal(withMeeting.meetingOn(0).startTime, 32700);
  assert.equal(withoutMeeting.id, 103);
  assert.equal(withoutMeeting.meetingOn(0), undefined);
});

test("a class is on the map on its second weekly day, where it meets that day", async () => {
  const schedule = [thursdayDiscussion, lectureWithSecondDay];

  assert.deepEqual(await stopsOn("Thursday", schedule), [
    [23232, "Molecular Cellular Biology"],
    [23622, "Lind Hall"],
  ]);
  assert.deepEqual(await stopsOn("Monday", schedule), [
    [23232, "John T. Tate Hall"],
  ]);
});

test("a one-off exam is not drawn as a weekly class", async () => {
  assert.deepEqual(await stopsOn("Thursday", [lectureWithExams]), []);
  assert.deepEqual(await stopsOn("Friday", [lectureWithExams]), [
    [16060, "Willey Hall"],
  ]);
});
