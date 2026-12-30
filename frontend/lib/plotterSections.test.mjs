import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { loadPlotter, twinCities } from "./plotterPage.mjs";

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

const loadPage = (sections) =>
  loadPlotter({ fetch: async () => ({ json: async () => sections }) });

// declared with class, so it is not a property of the context
const loadApi = (sections) => vm.runInContext("SBAPI", loadPage(sections));

// the stops the map draws for a day, for a schedule of these API sections
const stopsOn = async (
  day,
  sections,
  ids = sections.map((section) => section.id)
) => {
  const context = loadPage(sections);
  const sectionData = await vm
    .runInContext("SBAPI", context)
    .fetchSectionInformation(ids, 1269, twinCities);
  return context
    .getDaySections(
      ids.map((id) => ({ id, color: "red" })),
      sectionData,
      day
    )
    .map((stop) => [stop.id, stop.location.location]);
};

test("a section's meeting gives its days and times", async () => {
  const api = loadApi([{ id: 101, meetings: [meeting] }]);
  const [section] = await api.fetchSectionInformation([101], 1273, twinCities);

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
    1273,
    twinCities
  );

  assert.equal(withMeeting.meetingsOn(0)[0].startTime, 32700);
  assert.equal(withoutMeeting.id, 103);
  assert.deepEqual([...withoutMeeting.meetingsOn(0)], []);
});

test("a class number the API does not know leaves the other classes on the map", async () => {
  const unknown = { valid: false, complete: false };

  assert.deepEqual(
    await stopsOn("Thursday", [thursdayDiscussion, unknown], [23622, 99999]),
    [[23622, "Lind Hall"]]
  );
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

test("a meeting in a building off the map is left off, not drawn elsewhere", async () => {
  const [lecture, elsewhere] = lectureWithSecondDay.meetings;
  const offTheMap = {
    id: 23232,
    meetings: [
      lecture,
      { ...elsewhere, room: { building: "University Square" } },
    ],
  };

  assert.deepEqual(await stopsOn("Thursday", [offTheMap]), []);
  assert.deepEqual(await stopsOn("Monday", [offTheMap]), [
    [23232, "John T. Tate Hall"],
  ]);
});

test("two meetings of a class on one day are both drawn, in time order", async () => {
  const twice = {
    id: 101,
    meetings: [
      { ...meeting, start_time: 50000, room: { building: "Ford Hall" } },
      { ...meeting, start_time: 40000, room: { building: "Rarig Center" } },
    ],
  };

  assert.deepEqual(await stopsOn("Monday", [twice]), [
    [101, "Rarig Center"],
    [101, "Ford Hall"],
  ]);
});

test("a class that meets only on single dates is drawn on their weekday", async () => {
  // OLPD 8011-001 meets on seven separate Fridays
  const friday = { ...meeting, monday: false, wednesday: false, friday: true };
  const seminar = {
    id: 15948,
    meetings: [
      ...[1789102800000, 1790312400000].map((date) => ({
        ...friday,
        start_date: date,
        end_date: date,
      })),
      // CI 5103-001 also has a term-long row with no day or room
      { ...noDays, ...semester, start_time: 0, end_time: 0, room: null },
    ],
  };

  assert.deepEqual(await stopsOn("Friday", [seminar]), [[15948, "Lind Hall"]]);
  assert.deepEqual(await stopsOn("Monday", [seminar]), []);
});

test("a meeting split into two parts of the term is drawn once per building", async () => {
  const split = {
    id: 17891,
    meetings: [
      { ...meeting, end_date: 1790830800000 },
      { ...meeting, start_date: 1791003600000 },
    ],
  };

  assert.deepEqual(await stopsOn("Monday", [split]), [[17891, "Lind Hall"]]);

  // CLA 1005 moves to another building partway through the term
  const [early, late] = split.meetings;
  const moved = {
    id: 17198,
    meetings: [early, { ...late, room: { building: "Appleby Hall" } }],
  };
  assert.deepEqual(await stopsOn("Monday", [moved]), [
    [17198, "Lind Hall"],
    [17198, "Appleby Hall"],
  ]);
});

test("hovering a class brings each of its stops that day to the front", () => {
  const context = loadPage([]);
  const filled = [];
  let at;
  const canvas = new Proxy(
    { canvas: {} },
    {
      get: (target, key) => {
        if (key in target) return target[key];
        if (key === "arc") {
          return (x, y) => {
            at = `${x},${y}`;
          };
        }
        if (key === "fill") return () => filled.push([at, target.fillStyle]);
        return () => {};
      },
    }
  );
  const here = { x: 1, y: 1 };
  const there = { x: 2, y: 2 };
  // the hovered class meets twice; another class is in its second building later
  const stops = [
    { id: 101, location: here, color: "red" },
    { id: 101, location: there, color: "red" },
    { id: 102, location: there, color: "blue" },
  ];

  const Mapper = vm.runInContext("Mapper", context);
  new Mapper(canvas).drawMap({ sections: stops, highlight: 101 });

  const onTop = Object.fromEntries(filled);
  assert.deepEqual(onTop, { "1,1": "red", "2,2": "red" });
});

test("a map with a hovered class draws each stop once", () => {
  const context = loadPage([]);
  const drawn = [];
  const canvas = new Proxy(
    { canvas: {} },
    {
      get: (target, key) => {
        if (key in target) return target[key];
        if (key === "arc") return (x, y) => drawn.push(`${x},${y}`);
        return () => {};
      },
    }
  );
  const stops = [
    { id: 101, location: { x: 1, y: 1 }, color: "red" },
    { id: 102, location: { x: 2, y: 2 }, color: "blue" },
    { id: 103, location: { x: 3, y: 3 }, color: "green" },
  ];

  const Mapper = vm.runInContext("Mapper", context);
  new Mapper(canvas).drawMap({ sections: stops, highlight: 102 });

  // the hovered stop goes last so it sits on top of the grayed ones
  assert.deepEqual(drawn, ["1,1", "3,3", "2,2"]);
});
