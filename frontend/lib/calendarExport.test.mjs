import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const calendarDir = new URL(
  "../../chrome-extension/calendar/",
  import.meta.url
);

// Runs the MyU content scripts, in manifest order, against a stubbed page.
const loadCalendarScripts = ({ alert, sendMessage, document } = {}) => {
  const context = vm.createContext({
    console: { log() {}, error() {} },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
    },
    chrome: {
      runtime: { getURL: (path) => path, sendMessage },
      storage: {
        sync: { get: async () => ({}) },
        onChanged: { addListener: () => {} },
      },
    },
    document: { body: {}, querySelector: () => null, ...document },
    fetch: async () => ({ text: async () => "" }),
    alert,
  });
  [
    "utils/date.js",
    "utils/icsFile.js",
    "utils/scraper.js",
    "calendar.js",
  ].forEach((file) =>
    vm.runInContext(readFileSync(new URL(file, calendarDir), "utf8"), context)
  );
  return context;
};

// The parts of a MyU `.myu_calendar-class` element that the scraper reads.
const meetingElement = (detailLines) => {
  const children = {
    ".myu_calendar-class-details": { innerHTML: detailLines.join("<br>") },
    ".myu_calendar-class-name": { innerText: "CSCI 8970 (001) Colloquium" },
    ".myu_calendar-class-name-color-referencer": { innerText: "CSCI 8970" },
  };
  const attributes = {
    "data-strm": "1259",
    "data-class-nbr": "12345",
    "data-fulldate": "20250908",
  };
  return {
    classList: { contains: () => false },
    dataset: { institution: "UMNTC" },
    getAttribute: (name) => attributes[name],
    querySelector: (selector) => children[selector],
  };
};

const scrapedMeetingType = async (detailLines) => {
  const week = {
    querySelector: () => ({
      querySelectorAll: () => [meetingElement(detailLines)],
    }),
  };
  const weekToJSON = vm.runInContext(
    "weekToJSON",
    loadCalendarScripts({ document: { createElement: () => week } })
  );
  const { meetingObjects } = await weekToJSON("2025-09-08");
  return meetingObjects[0].meetingType;
};

const detailLinesFor = (type) => [
  type,
  "09:05 AM - 09:55 AM",
  " Keller Hall 3-210 ",
];

const assertTypesRead = (types) =>
  Promise.all(
    types.map(async (type) =>
      assert.equal(await scrapedMeetingType(detailLinesFor(type)), type)
    )
  );

test("the three known meeting types read as before", () =>
  assertTypesRead(["Lecture", "Discussion", "Laboratory"]));

test("any other meeting type is read instead of throwing", () =>
  assertTypesRead(["Seminar", "Studio", "Field Work", "Independent Study"]));

test("a meeting with no type line still exports, without a type", async () => {
  assert.equal(await scrapedMeetingType(detailLinesFor("").slice(1)), "");
});

test("a failed scrape stops the export after the alert", async () => {
  const alerts = [];
  const sentMessages = [];
  const loadingPage = { remove() {} };
  const context = loadCalendarScripts({
    alert: (message) => alerts.push(message),
    sendMessage: (message) => sentMessages.push(message),
    document: {
      createElement: () => ({ content: { firstChild: loadingPage } }),
      getElementsByClassName: () =>
        Array.from({ length: 5 }, () => ({ insertBefore() {} })),
      querySelector: () => null, // no week heading, so the scrape throws
    },
  });

  await vm.runInContext("buttonBody", context)();

  assert.equal(alerts.length, 1);
  assert.deepEqual(sentMessages, []);
});

test("the first class repeats until its own last day, not a week later", async () => {
  const classDetailRow = {
    "[data-th='Days and Times']": "-M-W-F- 09:05 AM - 09:55 AM",
    '[data-th="Days and Times"]': "-M-W-F- 09:05 AM - 09:55 AM",
    '[data-th="Meeting Dates"]': "09/08/2025 - 12/10/2025",
    '[data-th="Room"]': "Keller Hall 3-210",
  };
  const row = {
    querySelector: (selector) => ({ innerText: classDetailRow[selector] }),
  };
  // Answers both MyU pages the scraper reads: a week of the schedule and the
  // details of one class.
  const page = {
    querySelector: (selector) =>
      selector === ".myu_calendar"
        ? {
            querySelectorAll: () => [
              meetingElement([
                "Lecture",
                "09:05 - 09:55 AM",
                " Keller Hall 3-210 ",
              ]),
            ],
          }
        : { querySelector: () => ({ querySelectorAll: () => [row] }) },
  };
  const context = loadCalendarScripts({
    document: { createElement: () => page },
  });

  const { coursesInfo } = await vm.runInContext(
    "scrapeASemester",
    context
  )("2025-09-08");
  const { rRule } = vm.runInContext(
    "courseToExportJSON",
    context
  )(coursesInfo[0]).calendarStrings;

  assert.equal(
    rRule,
    "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=MO,WE,FR"
  );
});

test("scraping and exporting a schedule creates no global variables", async () => {
  // One course listed for Wednesdays whose only scraped meeting is a Monday:
  // every week has an excluded date and an additional meeting.
  const cells = {
    "Days and Times": "---W--- 09:05 AM - 09:55 AM",
    "Meeting Dates": "09/08/2025 - 09/15/2025",
    Room: " Keller Hall 3-210 ",
  };
  const row = {
    querySelector: (selector) => ({
      innerText: cells[selector.match(/data-th=["'](.*)["']/)[1]],
    }),
  };
  const meetings = [
    meetingElement(["Lecture", "09:05 - 09:55 AM", " Keller Hall 3-210 "]),
  ];
  const page = {
    querySelector: (selector) =>
      selector === ".myu_calendar"
        ? { querySelectorAll: () => meetings }
        : { querySelector: () => ({ querySelectorAll: () => [row] }) },
  };
  const context = loadCalendarScripts({
    document: { createElement: () => page },
  });
  const globalsBefore = Object.keys(context);

  const exported = await vm.runInContext(
    `scrapeASemester("2025-09-08").then((scrape) => {
      const portable = dataToExportJSON(scrape);
      return [
        scrape.coursesInfo[0].excludedDates.length,
        scrape.additionalMeetings.length,
        dataToRecurringICS(scrape),
        createData(scrape),
        portableToIcsBlob(portable),
        formatDaysOfWeek(scrape.coursesInfo[0].daysOfWeek, "MO,"),
      ];
    })`,
    context
  );

  const [excludedDates, additionalMeetings] = exported;
  assert.deepEqual([excludedDates, additionalMeetings], [3, 3]);
  assert.deepEqual(Object.keys(context), globalsBefore);
});
