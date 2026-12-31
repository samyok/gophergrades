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
    fetch: async () => ({ ok: true, text: async () => "" }),
    alert,
  });
  [
    "../settings.js",
    "utils/date.js",
    "utils/icsFile.js",
    "utils/scraper.js",
    "calendar.js",
  ].forEach((file) =>
    vm.runInContext(readFileSync(new URL(file, calendarDir), "utf8"), context)
  );
  return context;
};

// A MyU details element as the browser parses it: one text node per line with
// a <br> between them.
const detailsElement = (detailLines) => ({
  childNodes: detailLines.flatMap((line, i) => [
    ...(i > 0 ? [{ nodeName: "BR", textContent: "" }] : []),
    { nodeName: "#text", textContent: line },
  ]),
});

// The parts of a MyU `.myu_calendar-class` element that the scraper reads.
const meetingElement = (
  detailLines,
  {
    courseNum = "12345",
    name = "CSCI 8970",
    fullDate = "20250908",
    term = "1259",
  } = {}
) => {
  const children = {
    ".myu_calendar-class-details": detailsElement(detailLines),
    ".myu_calendar-class-name": { innerText: `${name} (001) Colloquium` },
    ".myu_calendar-class-name-color-referencer": { innerText: name },
  };
  const attributes = {
    "data-strm": term,
    "data-class-nbr": courseNum,
    "data-fulldate": fullDate,
  };
  return {
    classList: { contains: () => false },
    dataset: { institution: "UMNTC" },
    getAttribute: (attribute) => attributes[attribute],
    querySelector: (selector) => children[selector],
  };
};

// Scrapes a week holding one meeting and returns it with the scripts' context.
const scrapeMeeting = async (detailLines) => {
  const week = {
    querySelector: () => ({
      querySelectorAll: () => [meetingElement(detailLines)],
    }),
  };
  const context = loadCalendarScripts({
    document: { createElement: () => week },
  });
  const { meetingObjects } = await vm.runInContext(
    "weekToJSON",
    context
  )("2025-09-08");
  return { meeting: meetingObjects[0], context };
};

const scrapedMeetingType = async (detailLines) =>
  (await scrapeMeeting(detailLines)).meeting.meetingType;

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

// MyU's spring 2020 schedule page ended the room line at the room, with no space after it.
test("a room with no space after it is read instead of throwing", async () => {
  const { meeting } = await scrapeMeeting([
    "Lecture",
    "8:00 - 8:50 AM",
    " Ferguson Hall 225",
    "",
  ]);
  assert.equal(meeting.room, "Ferguson Hall 225");
  assert.equal(meeting.meetingType, "Lecture");
});

test('a one-off meeting exports "&", "<" and ">" as plain text', async () => {
  const { meeting, context } = await scrapeMeeting([
    "Lab & Field <Exam>",
    "06:00 - 08:00 PM",
    " Eng. & Fisheries Lab <110> ",
  ]);
  context.scraped = { coursesInfo: [], additionalMeetings: [meeting] };
  const { cal, ics } = JSON.parse(
    vm.runInContext(
      `(() => {
        const cal = dataToExportJSON(scraped);
        return JSON.stringify({ cal, ics: portableToIcsBlob(cal) });
      })()`,
      context
    )
  );

  // Google Calendar gets the stored room as the event's location.
  assert.equal(cal.additionalMeetings[0].room, "Eng. & Fisheries Lab <110>");
  assert.equal(cal.additionalMeetings[0].meetingType, "Lab & Field <Exam>");
  assert.match(ics, /^LOCATION:Eng\. & Fisheries Lab <110>\r$/m);
  assert.match(ics, /^SUMMARY:CSCI 8970: Colloquium\r$/m);
  assert.match(ics, /^DESCRIPTION:Lab & Field <Exam>\r$/m);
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
      getElementsByClassName: () => [{ after() {} }],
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
  // each of the 18 scraped weeks of the fall term has an additional meeting,
  // and the one Wednesday within the course's dates is excluded.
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
        portableToIcsBlob(portable),
        formatDaysOfWeek(scrape.coursesInfo[0].daysOfWeek, "MO,"),
      ];
    })`,
    context
  );

  const [excludedDates, additionalMeetings] = exported;
  assert.deepEqual([excludedDates, additionalMeetings], [1, 18]);
  assert.deepEqual(Object.keys(context), globalsBefore);
});

// A fall schedule as MyU serves it: one full-semester class and two
// half-semester ones, so no single week shows all three.
const FULL_SEMESTER = {
  courseNum: "20210",
  name: "CSCI 2021",
  days: [1, 3, 5],
  daysAndTimes: "-M-W-F- 09:05 AM - 09:55 AM",
  weekTime: "09:05 - 09:55 AM",
  dates: ["09/02/2025", "12/10/2025"],
};
const FIRST_HALF = {
  courseNum: "10070",
  name: "PE 1007",
  days: [2, 4],
  daysAndTimes: "--T-Th-- 01:25 PM - 02:15 PM",
  weekTime: "01:25 - 02:15 PM",
  dates: ["09/02/2025", "10/20/2025"],
};
const SECOND_HALF = {
  courseNum: "10150",
  name: "PE 1015",
  days: [2, 4],
  daysAndTimes: "--T-Th-- 01:25 PM - 02:15 PM",
  weekTime: "01:25 - 02:15 PM",
  dates: ["10/21/2025", "12/10/2025"],
};

const usDate = (text) => {
  const [month, day, year] = text.split("/");
  return Date.UTC(year, month - 1, day);
};

// The schedule's meetings in the week (Sunday to Saturday) containing `day`.
const meetingsInWeekOf = (courses, day) => {
  const sunday = new Date(day);
  sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
  return courses.flatMap((course) =>
    course.days
      .map((weekday) => sunday.getTime() + weekday * 24 * 60 * 60 * 1000)
      .filter(
        (date) =>
          date >= usDate(course.dates[0]) && date <= usDate(course.dates[1])
      )
      .map((date) =>
        meetingElement(["Lecture", course.weekTime, " Cooke Hall 215 "], {
          ...course,
          fullDate: new Date(date)
            .toISOString()
            .slice(0, 10)
            .replaceAll("-", ""),
        })
      )
  );
};

// Clicks the export button on a MyU page showing the week of 09/08/2025 and
// returns the alerts shown. `weekPage` is the page `fetch` gets for that week;
// `shownClass` is a class the open page shows in it, if any.
const alertsAfterExport = async (
  fetchPage,
  { weekPage = {}, shownClass = null } = {}
) => {
  const alerts = [];
  const loadingPage = { remove() {} };
  const context = loadCalendarScripts({
    alert: (message) => alerts.push(message),
    sendMessage: () => {},
    document: {
      createElement: (tag) =>
        tag === "template"
          ? { content: { firstChild: loadingPage } }
          : weekPage,
      getElementsByClassName: () => [{ after() {} }],
      querySelector: (selector) =>
        ({
          ".myu_heading-nav": {
            querySelector: () => ({ innerText: "Week of 09/08/2025" }),
          },
          ".myu_calendar-class:not(.no-class)": shownClass,
        }[selector] ?? null),
    },
  });
  context.fetch = fetchPage;

  await vm.runInContext("buttonBody", context)();
  return alerts;
};

const EMPTY_WEEK_ALERT = /navigate to a week with scheduled courses/;

const OK_PAGE = async () => ({ ok: true, text: async () => "" });
// a page with no schedule on it, e.g. an empty week or a sign-in page
const NO_SCHEDULE = { weekPage: { querySelector: () => null } };

test("a week without classes asks for a week that has some", async () => {
  const alerts = await alertsAfterExport(OK_PAGE, NO_SCHEDULE);

  assert.equal(alerts.length, 1);
  assert.match(alerts[0], EMPTY_WEEK_ALERT);
});

test("a page without a schedule is a failure when the open week shows classes", async () => {
  const alerts = await alertsAfterExport(OK_PAGE, {
    ...NO_SCHEDULE,
    shownClass: {},
  });

  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /could not read your schedule/i);
});

test("a schedule that fails to load is not reported as an empty week", async () => {
  const failures = {
    "no connection": async () => {
      throw new TypeError("Failed to fetch");
    },
    "an error page": async () => ({
      ok: false,
      status: 503,
      text: async () => "",
    }),
  };

  await Promise.all(
    Object.entries(failures).map(async ([failure, fetchPage]) => {
      const alerts = await alertsAfterExport(fetchPage);

      assert.equal(alerts.length, 1, failure);
      assert.doesNotMatch(alerts[0], EMPTY_WEEK_ALERT, failure);
      assert.match(alerts[0], /could not read your schedule/i, failure);
    })
  );
});

// Exports `courses` (in the order MyU lists them) from the week of `sampleDate`
// and returns each class's recurring events, plus the number of one-off events.
// Entries that share a `courseNum` are the rows of one class's details.
// `fetchPage` stands in for `fetch`; a page's text is the URL asked for.
const exportSchedule = async (
  courses,
  sampleDate,
  fetchPage = async (url) => ({ ok: true, text: async () => url })
) => {
  const cellsOf = (course) => ({
    "Days and Times": course.daysAndTimes,
    "Meeting Dates": course.dates.join(" - "),
    Room: course.room ?? "Cooke Hall 215",
  });
  // The scraper sets each page's innerHTML to what `fetch` returned (here, the
  // URL it asked for), then queries it.
  const createPage = () => ({
    querySelector(selector) {
      const params = new URL(this.innerHTML).searchParams;
      if (selector === ".myu_calendar") {
        const meetings = meetingsInWeekOf(courses, params.get("effdt"));
        return meetings.length ? { querySelectorAll: () => meetings } : null;
      }
      const rows = courses
        .filter((course) => course.courseNum === params.get("CLASS_NBR"))
        .map(cellsOf)
        .map((cells) => ({
          querySelector: (cell) => ({
            innerText: cells[cell.match(/data-th=["'](.*)["']/)[1]],
          }),
        }));
      return { querySelector: () => ({ querySelectorAll: () => rows }) };
    },
  });
  const context = loadCalendarScripts({
    document: { createElement: createPage },
  });
  context.fetch = fetchPage;

  const exported = await vm.runInContext(
    "(date) => scrapeASemester(date).then(dataToExportJSON)",
    context
  )(sampleDate);
  const recurring = {};
  exported.courses.forEach(({ courseName, calendarStrings }) => {
    const { dtStart, rRule, exDates } = calendarStrings;
    (recurring[courseName] ??= []).push(dtStart, rRule, ...exDates);
  });
  return { recurring, oneOffEvents: exported.additionalMeetings.length };
};

// A class with two weekly times, which has one details row for each.
const MATH_4242 = {
  courseNum: "22592",
  name: "MATH 4242",
  days: [1, 3, 5],
  daysAndTimes: "-M-W-F- 09:05 AM - 09:55 AM",
  weekTime: "09:05 - 09:55 AM",
  dates: ["09/02/2025", "12/10/2025"],
};
const MATH_4242_THURSDAY = {
  ...MATH_4242,
  days: [4],
  daysAndTimes: "----Th-- 09:05 AM - 09:55 AM",
};
const MATH_4242_EVENTS = [
  "20250903T090500",
  "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=MO,WE,FR",
  "20250904T090500",
  "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=TH",
];

test("every weekly time of a class exports from its own first day", async () => {
  assert.deepEqual(
    await exportSchedule([MATH_4242, MATH_4242_THURSDAY], "2025-09-08"),
    { recurring: { "MATH 4242": MATH_4242_EVENTS }, oneOffEvents: 0 }
  );
});

test("exams listed with a class stay one-off events", async () => {
  const exam = {
    ...MATH_4242,
    days: [2],
    daysAndTimes: "--T---- 06:00 PM - 08:00 PM",
    weekTime: "06:00 - 08:00 PM",
  };
  assert.deepEqual(
    await exportSchedule(
      [
        MATH_4242,
        MATH_4242_THURSDAY,
        { ...exam, dates: ["10/14/2025", "10/14/2025"] },
        { ...exam, dates: ["11/18/2025", "11/18/2025"] },
      ],
      "2025-09-08"
    ),
    { recurring: { "MATH 4242": MATH_4242_EVENTS }, oneOffEvents: 2 }
  );
});

test("a first class listed apart from the weekly time exports with it", async () => {
  const lab = {
    courseNum: "63070",
    name: "NURS 3705",
    days: [2],
    daysAndTimes: "--T---- 01:25 PM - 05:30 PM",
    weekTime: "01:25 - 05:30 PM",
  };
  assert.deepEqual(
    await exportSchedule(
      [
        { ...lab, dates: ["09/02/2025", "09/02/2025"] },
        { ...lab, dates: ["09/16/2025", "12/10/2025"] },
      ],
      "2025-09-16"
    ),
    {
      recurring: {
        "NURS 3705": [
          "20250902T132500",
          "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=TU",
          "20250909T132500",
        ],
      },
      oneOffEvents: 0,
    }
  );
});

test("a class that changes rooms exports each room for its own dates", async () => {
  const events = await exportSchedule(
    [
      { ...MATH_4242, dates: ["09/02/2025", "10/15/2025"], room: "Ford 110" },
      { ...MATH_4242, dates: ["10/16/2025", "12/10/2025"] },
    ],
    "2025-09-08"
  );
  assert.deepEqual(events, {
    recurring: {
      "MATH 4242": [
        "20250903T090500",
        "FREQ=WEEKLY;WKST=SU;UNTIL=20251015T235900;BYDAY=MO,WE,FR",
        "20251017T090500",
        "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=MO,WE,FR",
      ],
    },
    oneOffEvents: 0,
  });
});

test("a class in two rooms at once exports each weekly time once", async () => {
  assert.deepEqual(
    await exportSchedule(
      [
        MATH_4242,
        MATH_4242_THURSDAY,
        { ...MATH_4242, room: "Ford 110" },
        { ...MATH_4242_THURSDAY, room: "Ford 110" },
      ],
      "2025-09-08"
    ),
    { recurring: { "MATH 4242": MATH_4242_EVENTS }, oneOffEvents: 0 }
  );
});

test("an exam weeks after the last class is still exported", async () => {
  const exam = {
    ...MATH_4242,
    days: [2],
    daysAndTimes: "--T---- 09:05 AM - 09:55 AM",
    dates: ["11/25/2025", "11/25/2025"],
  };
  const firstHalf = { ...MATH_4242, dates: ["09/02/2025", "10/20/2025"] };
  const { oneOffEvents } = await exportSchedule(
    [firstHalf, exam],
    "2025-09-08"
  );
  assert.equal(oneOffEvents, 1);
});

test("a weekly time that never meets starts on its own weekday", async () => {
  const neverMeets = { ...MATH_4242_THURSDAY, days: [] };
  const { recurring } = await exportSchedule(
    [MATH_4242, neverMeets],
    "2025-09-08"
  );
  assert.equal(recurring["MATH 4242"][2], "20250904T090500");
});

test("a one-day meeting before a weekly time starts stays a one-off event", async () => {
  const oneDay = {
    ...MATH_4242,
    days: [5],
    daysAndTimes: "-----F- 09:05 AM - 09:55 AM",
    dates: ["09/05/2025", "09/05/2025"],
  };
  const weekly = { ...MATH_4242, dates: ["09/08/2025", "12/10/2025"] };
  assert.deepEqual(await exportSchedule([oneDay, weekly], "2025-09-08"), {
    recurring: { "MATH 4242": ["20250908T090500", MATH_4242_EVENTS[1]] },
    oneOffEvents: 1,
  });
});

const EVERY_CLASS_RECURRING = {
  recurring: {
    "CSCI 2021": [
      "20250903T090500",
      "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=MO,WE,FR",
    ],
    "PE 1007": [
      "20250902T132500",
      "FREQ=WEEKLY;WKST=SU;UNTIL=20251020T235900;BYDAY=TU,TH",
    ],
    "PE 1015": [
      "20251021T132500",
      "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=TU,TH",
    ],
  },
  oneOffEvents: 0,
};

test("a second-half class exports as a recurring event from a first-half week", async () => {
  assert.deepEqual(
    await exportSchedule(
      [FULL_SEMESTER, FIRST_HALF, SECOND_HALF],
      "2025-09-08"
    ),
    EVERY_CLASS_RECURRING
  );
});

test("a first-half class exports as a recurring event from a second-half week", async () => {
  assert.deepEqual(
    await exportSchedule(
      [FULL_SEMESTER, FIRST_HALF, SECOND_HALF],
      "2025-11-03"
    ),
    EVERY_CLASS_RECURRING
  );
});

test("the whole term exports when a half-semester class is listed first", async () => {
  assert.deepEqual(
    await exportSchedule(
      [FIRST_HALF, FULL_SEMESTER, SECOND_HALF],
      "2025-09-08"
    ),
    EVERY_CLASS_RECURRING
  );
});

test("two half-semester classes with no week in common both export", async () => {
  const { recurring } = EVERY_CLASS_RECURRING;
  const halves = {
    recurring: {
      "PE 1007": recurring["PE 1007"],
      "PE 1015": recurring["PE 1015"],
    },
    oneOffEvents: 0,
  };
  assert.deepEqual(
    await exportSchedule([FIRST_HALF, SECOND_HALF], "2025-09-08"),
    halves
  );
  assert.deepEqual(
    await exportSchedule([FIRST_HALF, SECOND_HALF], "2025-11-03"),
    halves
  );
});

// A summer schedule with five weeks between its two classes: the May session
// and the second half of the summer session belong to one term.
const MAY_SESSION = {
  term: "1275",
  courseNum: "81007",
  name: "PE 1007",
  days: [1, 2, 3, 4, 5],
  daysAndTimes: "-MTWThF- 09:05 AM - 11:00 AM",
  weekTime: "09:05 - 11:00 AM",
  dates: ["05/17/2027", "06/04/2027"],
};
const SECOND_HALF_OF_SUMMER = {
  term: "1275",
  courseNum: "81271",
  name: "MATH 1271",
  days: [1, 2, 3, 4],
  daysAndTimes: "-MTWTh-- 01:25 PM - 03:20 PM",
  weekTime: "01:25 - 03:20 PM",
  dates: ["07/06/2027", "07/29/2027"],
};

test("classes of one term with weeks of no meetings between them both export", async () => {
  const bothSessions = {
    recurring: {
      "PE 1007": [
        "20270517T090500",
        "FREQ=WEEKLY;WKST=SU;UNTIL=20270604T235900;BYDAY=MO,TU,WE,TH,FR",
      ],
      "MATH 1271": [
        "20270706T132500",
        "FREQ=WEEKLY;WKST=SU;UNTIL=20270729T235900;BYDAY=MO,TU,WE,TH",
      ],
    },
    oneOffEvents: 0,
  };
  const schedule = [MAY_SESSION, SECOND_HALF_OF_SUMMER];
  assert.deepEqual(await exportSchedule(schedule, "2027-05-24"), bothSessions);
  assert.deepEqual(await exportSchedule(schedule, "2027-07-12"), bothSessions);
});

test("a week page that comes back as an error fails the scrape", () =>
  assert.rejects(
    exportSchedule([FULL_SEMESTER], "2025-09-08", async (url) => ({
      ok: !url.endsWith("effdt=2025-10-05"),
      status: 503,
      text: async () => url,
    })),
    /week page failed to load \(503\)/
  ));

test("a class details page that comes back as an error fails the scrape", () =>
  assert.rejects(
    exportSchedule([FULL_SEMESTER], "2025-09-08", async (url) => ({
      ok: !url.includes("CLASS_NBR="),
      status: 503,
      text: async () => url,
    })),
    /class page failed to load \(503\)/
  ));

// MyU writes the days as one letter each, except "Th" and, by the scraper's
// own day patterns, "Su" and "Sa": the day text is not always 7 characters.
const weekendClass = (name, days, dayText) => ({
  courseNum: name.replace(/\D/g, ""),
  name,
  days,
  daysAndTimes: `${dayText} 10:00 AM - 11:15 AM`,
  weekTime: "10:00 - 11:15 AM",
  dates: ["09/02/2025", "12/10/2025"],
});

test("weekend classes export on their own days", async () => {
  const until = "FREQ=WEEKLY;WKST=SU;UNTIL=20251210T235900;BYDAY=";
  const { recurring } = await exportSchedule(
    [
      weekendClass("ART 1601", [6], "------Sa"),
      weekendClass("ART 1602", [4, 6], "----Th-Sa"),
      weekendClass("ART 1603", [1, 3, 5, 6], "-M-W-FSa"),
      weekendClass("ART 1604", [0], "Su------"),
      weekendClass("ART 1605", [0, 6], "Su-----Sa"),
    ],
    "2025-09-08"
  );
  assert.deepEqual(recurring, {
    "ART 1601": ["20250906T100000", `${until}SA`],
    "ART 1602": ["20250904T100000", `${until}TH,SA`],
    "ART 1603": ["20250903T100000", `${until}MO,WE,FR,SA`],
    "ART 1604": ["20250907T100000", `${until}SU`],
    "ART 1605": ["20250906T100000", `${until}SU,SA`],
  });
});
