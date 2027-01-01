import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import vm from "node:vm";

const extensionScript = (path) =>
  readFileSync(
    new URL(`../../chrome-extension/${path}`, import.meta.url),
    "utf8"
  );

const { rrulestr } = createRequire(import.meta.url)(
  "../../chrome-extension/static/vendor/rrule.min.js"
);

const SCRIPTS = [
  "calendar/utils/date.js",
  "frontend/gcal/colors.js",
  "calendar/utils/icsFile.js",
  "frontend/gcal/add.js",
].map(extensionScript);

const COURSE = {
  courseName: "CSCI 2041",
  prettyName: "Advanced Programming Principles",
  meetingType: "Lecture",
  timeRange: "1:25 PM - 2:15 PM",
  room: "Keller Hall 3-210",
  calendarStrings: {
    rRule: "FREQ=WEEKLY;WKST=SU;UNTIL=20270507T235900;BYDAY=MO,WE,FR",
    exDates: [],
    dtStart: "20270119T132500",
    dtEnd: "20270119T141500",
  },
};

const jsonResponse = (status, body) => ({
  ok: status < 400,
  status,
  json: async () => body,
});

const FORBIDDEN = jsonResponse(403, {
  error: { code: 403, message: "Insufficient authentication scopes." },
});

// Loads the "Add to Calendar" page script on a stub page holding one class,
// clicks "Continue with Google" `clicks` times before sign-in answers and
// returns what the page shows afterwards.
// `token` is what Google sign-in hands back; `google` answers each API call.
// `cal` is the schedule the MyU scraper stored; `cards` collects the HTML of
// each class card the review screen draws; `elements` collects the page's
// elements by selector. `identity` is the browser's chrome.identity.
const importClasses = async ({
  token,
  google,
  course = COURSE,
  cal = { courses: [course], additionalMeetings: [] },
  cards = [],
  clicks = 1,
  identity = {
    getAuthToken: (options, callback) => setImmediate(() => callback(token)),
  },
  elements: page = {},
}) => {
  const elements = page;
  const element = (selector) => {
    elements[selector] ??= {
      hidden: ["#loading-screen", "#no-schedule-screen", "#add-error"].includes(
        selector
      ),
      checked: true,
      textContent: "",
      listeners: {},
      classes: [],
      classList: {
        add: (name) => {
          if (name === "hidden") elements[selector].hidden = true;
          else elements[selector].classes.push(name);
        },
        remove: () => {
          elements[selector].hidden = false;
        },
      },
      addEventListener: (type, listener) => {
        elements[selector].listeners[type] = listener;
      },
      appendChild: () => {},
      focus: () => {},
    };
    return elements[selector];
  };
  const requests = [];
  const location = { hostname: "extension", pathname: "/add.html", href: "" };

  const context = vm.createContext({
    console: { log: () => {}, error: () => {} },
    location,
    window: { location, screen: { width: 1280, height: 720 } },
    navigator: { language: "en-US" },
    document: {
      referrer: "",
      title: "Add to Calendar",
      querySelector: element,
      get body() {
        return element("body");
      },
      createElement: () => ({
        content: {
          firstChild: {
            style: { setProperty: () => {} },
            querySelectorAll: () => [],
          },
        },
        set innerHTML(html) {
          cards.push(html);
        },
      }),
    },
    rrule: {
      RRule: class {
        static parseString() {}

        // eslint-disable-next-line class-methods-use-this -- stands in for rrule's instance method
        toText() {
          return "every week";
        }
      },
    },
    chrome: {
      runtime: {},
      storage: {
        local: {
          get: (keys, callback) => setImmediate(() => callback({ cal })),
        },
      },
      identity,
    },
    fetch: async (url, { method, body }) => {
      if (!url.startsWith("https://www.googleapis.com/")) {
        return jsonResponse(200, {});
      }
      requests.push(`${method} ${new URL(url).pathname}`);
      return google(url, body && JSON.parse(body));
    },
  });
  SCRIPTS.forEach((script) => vm.runInContext(script, context));
  await new Promise(setImmediate);

  // Like a browser, a disabled button gets no click.
  const addButton = element("#add");
  await Promise.all(
    Array.from({ length: clicks }, () =>
      addButton.disabled ? undefined : addButton.listeners.click({})
    )
  );

  return {
    requests,
    openedUrl: location.href,
    reviewScreenShown: !element("#initial-screen").hidden,
    loadingScreenShown: !element("#loading-screen").hidden,
    addButtonDisabled: Boolean(addButton.disabled),
    error: element("#add-error").hidden
      ? null
      : element("#add-error").textContent,
  };
};

test("a successful import shows Done! and opens Google Calendar", async () => {
  const result = await importClasses({
    token: "token",
    google: () => jsonResponse(200, { id: "new-calendar" }),
  });

  assert.deepEqual(result, {
    requests: [
      "POST /calendar/v3/calendars",
      "POST /calendar/v3/users/me/calendarList",
      "POST /calendar/v3/calendars/new-calendar/events",
    ],
    openedUrl: "https://calendar.google.com/calendar/",
    reviewScreenShown: false,
    loadingScreenShown: true,
    addButtonDisabled: true,
    error: null,
  });
});

test("import progress is written to the page as plain text", async () => {
  const page = {};
  await importClasses({
    token: "token",
    google: () => jsonResponse(200, { id: "new-calendar" }),
    elements: page,
  });

  const progress = page["#loading-screen .subtitle"];
  assert.equal(progress.textContent, "Done!");
  assert.equal("innerHTML" in progress, false);
});

test("Firefox, which has no Google sign-in, is not offered the Google import", async () => {
  const chromePage = {};
  const firefoxPage = {};
  await importClasses({ clicks: 0, elements: chromePage });
  await importClasses({ clicks: 0, elements: firefoxPage, identity: {} });

  assert.equal(chromePage.body, undefined);
  assert.deepEqual(firefoxPage.body.classes, ["no-google"]);
});

test("with no saved schedule the page says so instead of offering buttons", async () => {
  const page = {};
  const result = await importClasses({
    cal: null,
    clicks: 0,
    elements: page,
  });

  assert.equal(result.reviewScreenShown, false);
  assert.equal(page["#no-schedule-screen"]?.hidden, false);
});

test("a double click on Continue with Google imports the classes once", async () => {
  const result = await importClasses({
    token: "token",
    google: () => jsonResponse(200, { id: "new-calendar" }),
    clicks: 2,
  });

  assert.deepEqual(result.requests, [
    "POST /calendar/v3/calendars",
    "POST /calendar/v3/users/me/calendarList",
    "POST /calendar/v3/calendars/new-calendar/events",
  ]);
});

test("a failed Google request returns to the review screen with an error", async () => {
  const result = await importClasses({
    token: "token",
    google: () => FORBIDDEN,
  });

  assert.deepEqual(result, {
    requests: ["POST /calendar/v3/calendars"],
    openedUrl: "",
    reviewScreenShown: true,
    loadingScreenShown: false,
    addButtonDisabled: false,
    error:
      "Couldn't finish adding your classes to Google Calendar. Check Google Calendar for anything already added before trying again, or download the .ics file instead. (Insufficient authentication scopes.)",
  });
});

test("a failure part way through stops the import and does not open Google Calendar", async () => {
  const result = await importClasses({
    token: "token",
    google: (url) =>
      url.endsWith("/events")
        ? FORBIDDEN
        : jsonResponse(200, { id: "new-calendar" }),
  });

  assert.equal(result.openedUrl, "");
  assert.equal(result.reviewScreenShown, true);
  assert.match(
    result.error,
    /^Couldn't finish adding your classes to Google Calendar\./
  );
});

test("the import carries on when only coloring the new calendar fails", async () => {
  const result = await importClasses({
    token: "token",
    google: (url) =>
      url.endsWith("/calendarList")
        ? jsonResponse(409, { error: { code: 409, message: "Duplicate." } })
        : jsonResponse(200, { id: "new-calendar" }),
  });

  assert.deepEqual(result.requests, [
    "POST /calendar/v3/calendars",
    "POST /calendar/v3/users/me/calendarList",
    "POST /calendar/v3/calendars/new-calendar/events",
  ]);
  assert.equal(result.openedUrl, "https://calendar.google.com/calendar/");
  assert.equal(result.error, null);
});

test("a successful status with an unreadable body is an error", async () => {
  const result = await importClasses({
    token: "token",
    google: () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected end of JSON input");
      },
    }),
  });

  assert.equal(result.openedUrl, "");
  assert.equal(result.reviewScreenShown, true);
  assert.match(result.error, /\(Unexpected end of JSON input\)$/);
});

test("a response that is not JSON is reported with its status", async () => {
  const result = await importClasses({
    token: "token",
    google: () => ({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    }),
  });

  assert.equal(result.openedUrl, "");
  assert.match(result.error, /\(Google Calendar returned error 502\.\)$/);
});

test("a cancelled sign-in stays on the review screen with an error", async () => {
  const result = await importClasses({
    token: undefined,
    google: () => FORBIDDEN,
  });

  assert.deepEqual(result, {
    requests: [],
    openedUrl: "",
    reviewScreenShown: true,
    loadingScreenShown: false,
    addButtonDisabled: false,
    error:
      "Couldn't finish adding your classes to Google Calendar. Check Google Calendar for anything already added before trying again, or download the .ics file instead. (Google sign-in was cancelled.)",
  });
});

// Imports a weekly class whose last meeting is on `lastDay` (yyyymmdd) and
// returns the recurrence Google is sent for it.
const importedRecurrence = async (lastDay) => {
  const events = [];
  await importClasses({
    token: "token",
    course: {
      ...COURSE,
      calendarStrings: {
        ...COURSE.calendarStrings,
        rRule: `FREQ=WEEKLY;WKST=SU;UNTIL=${lastDay}T235900;BYDAY=MO`,
      },
    },
    google: (url, body) => {
      if (url.endsWith("/events")) events.push(body);
      return jsonResponse(200, { id: "new-calendar" });
    },
  });
  return events.map((event) => event.recurrence);
};

// A class repeats until 11:59 PM in Chicago on its last day, which Google is
// told in UTC: 6 hours later in December, 5 hours later in May.
test("a fall class repeats until the end of its last day in Chicago", async () => {
  assert.deepEqual(await importedRecurrence("20261214"), [
    ["RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20261215T055900Z;BYDAY=MO"],
  ]);
});

test("a spring class repeats until the end of its last day in Chicago", async () => {
  assert.deepEqual(await importedRecurrence("20270503"), [
    ["RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20270504T045900Z;BYDAY=MO"],
  ]);
});

// Builds a weekly class with the extension's own export code, the way the MyU
// scraper hands it over. Days are yyyy-mm-dd.
const exportedClass = ({ timeRange, weekdays, firstDay, lastDay, daysOff }) => {
  const context = vm.createContext({ console: { log: () => {} } });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  context.course = {
    ...COURSE,
    term: "1269",
    courseNum: "12345",
    timeRange,
    daysOfWeek: ["SU", "MO", "TU", "WE", "TH", "FR", "SA"].map((weekday) =>
      weekdays.includes(weekday)
    ),
    firstDate: new Date(firstDay),
    dateRange: [new Date(firstDay), new Date(lastDay)],
    excludedDates: daysOff.map((day) => new Date(day)),
  };
  return JSON.parse(
    vm.runInContext(
      `(() => {
        const exported = courseToExportJSON(course);
        const ics = portableToIcsBlob({
          courses: [exported],
          additionalMeetings: [],
        });
        return JSON.stringify({ exported, ics });
      })()`,
      context
    )
  );
};

// A UTC time such as "20261215T055900Z" as the clock time in Chicago.
const chicagoClock = (utc) =>
  new Date(utc.replace(/(..)(..)T(..)(..)(..)Z/, "-$1-$2T$3:$4:$5Z"))
    .toLocaleString("sv-SE", { timeZone: "America/Chicago" })
    .replace(/[-:]/g, "")
    .replace(" ", "T");

// Every meeting a recurrence produces, as Chicago clock times. Google and the
// .ics file both get a UTC UNTIL and Chicago EXDATEs.
const meetings = (dtStart, recurrenceLines) =>
  rrulestr(
    [`DTSTART:${dtStart}`, ...recurrenceLines]
      .join("\n")
      .replace(
        /UNTIL=(\d{8}T\d{6}Z)/,
        (match, until) => `UNTIL=${chicagoClock(until)}`
      )
      .replace(/^EXDATE;TZID=America\/Chicago:/m, "EXDATE:")
  )
    .all()
    .map((date) => date.toISOString().slice(0, 16));

const SCHEDULES = {
  "a fall daytime class": {
    timeRange: "09:05 AM - 09:55 AM",
    weekdays: ["MO", "WE", "FR"],
    firstDay: "2026-09-09",
    lastDay: "2026-12-14",
    daysOff: ["2026-11-27"],
    exDate: "EXDATE;TZID=America/Chicago:20261127T090500",
  },
  "a fall evening class": {
    timeRange: "08:00 PM - 09:15 PM",
    weekdays: ["TU", "TH"],
    firstDay: "2026-09-08",
    lastDay: "2026-12-15",
    daysOff: ["2026-11-26"],
    exDate: "EXDATE;TZID=America/Chicago:20261126T200000",
  },
  "a spring daytime class": {
    timeRange: "01:25 PM - 02:15 PM",
    weekdays: ["MO", "WE", "FR"],
    firstDay: "2027-01-20",
    lastDay: "2027-05-03",
    daysOff: ["2027-03-08", "2027-03-10", "2027-03-12"],
    exDate:
      "EXDATE;TZID=America/Chicago:20270308T132500,20270310T132500,20270312T132500",
  },
  "a spring evening class": {
    timeRange: "08:00 PM - 09:15 PM",
    weekdays: ["TU", "TH"],
    firstDay: "2027-01-19",
    lastDay: "2027-05-04",
    daysOff: ["2027-03-09", "2027-03-11"],
    exDate: "EXDATE;TZID=America/Chicago:20270309T200000,20270311T200000",
  },
};

Object.entries(SCHEDULES).forEach(([name, { exDate, ...schedule }]) =>
  test(`${name} skips the same days off in Google Calendar as in the .ics file`, async () => {
    const { exported, ics } = exportedClass(schedule);
    const events = [];
    await importClasses({
      token: "token",
      course: exported,
      google: (url, body) => {
        if (url.endsWith("/events")) events.push(body);
        return jsonResponse(200, { id: "new-calendar" });
      },
    });
    const [{ recurrence }] = events;
    const { dtStart } = exported.calendarStrings;
    const icsMeetings = meetings(
      dtStart,
      ics.split("BEGIN:VEVENT")[1].match(/^(RRULE|EXDATE)[:;].*$/gm)
    );

    assert.equal(recurrence[1], exDate);
    assert.equal(recurrence.length, 2);
    assert.deepEqual(meetings(dtStart, recurrence), icsMeetings);
    schedule.daysOff.forEach((day) =>
      assert.ok(!icsMeetings.some((meeting) => meeting.startsWith(day)))
    );
  })
);

// A weekly lecture with two evening exams, exported by the extension's own
// code and stored the way chrome.storage keeps it (as JSON).
const scheduleWithExams = (firstDate = "2027-01-20") => {
  const context = vm.createContext({ console: { log: () => {} } });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  const lecture = {
    ...COURSE,
    courseName: "STAT 3011",
    prettyName: "Intro to Statistical Analysis",
    term: "1273",
    courseNum: "54321",
    timeRange: "09:05 AM - 09:55 AM",
    daysOfWeek: [false, true, false, true, false, true, false],
    firstDate: new Date(firstDate),
    dateRange: [new Date("2027-01-20"), new Date("2027-05-03")],
    excludedDates: [],
  };
  const exam = (day) => ({
    ...lecture,
    timeRange: "06:00 - 08:00 PM",
    room: "Anderson Hall 210",
    date: new Date(day),
  });
  context.scraped = {
    coursesInfo: [lecture],
    additionalMeetings: [exam("2027-02-18"), exam("2027-04-01")],
  };
  return JSON.parse(
    vm.runInContext(
      `(() => {
        const cal = dataToExportJSON(scraped);
        return JSON.stringify({ cal, ics: portableToIcsBlob(cal) });
      })()`,
      context
    )
  );
};

const icsUids = (ics) => ics.match(/^UID:.*$/gm);

test("exporting a schedule again gives each event the same UID", () => {
  const first = icsUids(scheduleWithExams().ics);

  assert.deepEqual(icsUids(scheduleWithExams().ics), first);
  assert.equal(new Set(first).size, 3);
  first.forEach((uid) => assert.match(uid, /^UID:[\w.@-]+$/));
});

test("a class whose first meeting is cancelled keeps its UIDs", () => {
  assert.deepEqual(
    icsUids(scheduleWithExams("2027-01-22").ics),
    icsUids(scheduleWithExams().ics)
  );
});

test("two meetings of a class at the same time keep separate UIDs", () => {
  const context = vm.createContext({ console: { log: () => {} } });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  const exam = {
    term: "1273",
    courseNum: "54321",
    timeRange: "06:00 - 08:00 PM",
    date: new Date("2027-02-18"),
  };
  context.scraped = { coursesInfo: [], additionalMeetings: [exam, exam] };
  const uids = icsUids(
    vm.runInContext("portableToIcsBlob(dataToExportJSON(scraped))", context)
  );

  assert.equal(new Set(uids).size, 2);
});

test("exams on a single date reach Google Calendar as they do the .ics file", async () => {
  const { cal, ics } = scheduleWithExams();
  const events = [];
  const cards = [];
  await importClasses({
    token: "token",
    cal,
    cards,
    google: (url, body) => {
      if (url.endsWith("/events")) events.push(body);
      return jsonResponse(200, { id: "new-calendar" });
    },
  });

  const clock = (dateTime) => dateTime.replace(/[-:]|\.\d{3}/g, "");
  assert.deepEqual(
    events.map(({ start, end, location, recurrence }) => ({
      start: clock(start.dateTime),
      end: clock(end.dateTime),
      location,
      repeats: recurrence !== undefined,
    })),
    ics
      .split("BEGIN:VEVENT")
      .slice(1)
      .map((event) => ({
        start: event.match(/^DTSTART;TZID=America\/Chicago:(.*)$/m)[1],
        end: event.match(/^DTEND;TZID=America\/Chicago:(.*)$/m)[1],
        location: event.match(/^LOCATION:(.*)$/m)[1],
        repeats: /^RRULE:/m.test(event),
      }))
  );
  assert.deepEqual(
    events.map(({ start, recurrence }) => [start, recurrence]),
    [
      [
        { dateTime: "2027-01-20T09:05:00.000", timeZone: "America/Chicago" },
        ["RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20270504T045900Z;BYDAY=MO,WE,FR"],
      ],
      [
        { dateTime: "2027-02-18T18:00:00.000", timeZone: "America/Chicago" },
        undefined,
      ],
      [
        { dateTime: "2027-04-01T18:00:00.000", timeZone: "America/Chicago" },
        undefined,
      ],
    ]
  );
  // The file titles each event as Google does, with the meeting type in the
  // description of both.
  const title = "STAT 3011: Intro to Statistical Analysis";
  assert.deepEqual(
    events.map(({ summary }) => summary),
    [title, title, title]
  );
  assert.deepEqual(
    ics.match(/^SUMMARY:.*$/gm),
    Array(3).fill(`SUMMARY:${title}`)
  );
  events.forEach(({ description }) =>
    assert.match(description, />Lecture<\/b>/)
  );
  assert.deepEqual(
    ics.match(/^DESCRIPTION:.*$/gm),
    Array(3).fill("DESCRIPTION:Lecture")
  );
  assert.equal(cards.length, 1);
  assert.match(
    cards[0],
    /06:00 PM - 08:00 PM on Thu, Feb 18 in <b[^>]*>Anderson Hall 210<\/b>/
  );
  assert.match(cards[0], /06:00 PM - 08:00 PM on Thu, Apr 1 in /);
});

test("a single date that MyU's week view does not show is not exported", () => {
  const context = vm.createContext({ console: { log: () => {} } });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  const day = new Date("2027-10-03");
  const single = {
    ...COURSE,
    term: "1269",
    timeRange: "09:00 AM - 04:00 PM",
    daysOfWeek: [true, false, false, false, false, false, false],
    firstDate: day,
    dateRange: [day, day],
  };
  context.scraped = {
    coursesInfo: [
      { ...single, courseNum: "11111", excludedDates: [] },
      { ...single, courseNum: "22222", excludedDates: [day] },
    ],
    additionalMeetings: [],
  };
  const exported = vm.runInContext(
    "dataToExportJSON(scraped).courses.map(({ courseNum }) => courseNum)",
    context
  );

  assert.deepEqual([...exported], ["11111"]);
});

test("a class that meets on a single date is a single event, not a weekly one", async () => {
  const { exported, ics } = exportedClass({
    timeRange: "09:00 AM - 04:00 PM",
    weekdays: ["SU"],
    firstDay: "2027-10-03",
    lastDay: "2027-10-03",
    daysOff: [],
  });
  const events = [];
  const cards = [];
  await importClasses({
    token: "token",
    course: exported,
    cards,
    google: (url, body) => {
      if (url.endsWith("/events")) events.push(body);
      return jsonResponse(200, { id: "new-calendar" });
    },
  });

  assert.match(cards[0], /: 09:00 AM - 04:00 PM on Sun, Oct 3 in /);
  assert.deepEqual(
    events.map(({ start, end, recurrence }) => [start, end, recurrence]),
    [
      [
        { dateTime: "2027-10-03T09:00:00.000", timeZone: "America/Chicago" },
        { dateTime: "2027-10-03T16:00:00.000", timeZone: "America/Chicago" },
        undefined,
      ],
    ]
  );
  const [, icsEvent] = ics.split("BEGIN:VEVENT");
  assert.match(icsEvent, /^DTSTART;TZID=America\/Chicago:20271003T090000\r$/m);
  assert.doesNotMatch(icsEvent, /^RRULE:/m);
});

test('class text with "&" and markup is shown and sent as text, not HTML', async () => {
  const events = [];
  const cards = [];
  await importClasses({
    token: "token",
    course: {
      ...COURSE,
      courseName: "FW 4102",
      prettyName: "Fish & Wildlife <Bio>",
      meetingType: "Lab & Field",
      room: 'Eng. & Fisheries <a href="https://example.com">Lab</a>',
    },
    cards,
    google: (url, body) => {
      if (url.endsWith("/events")) events.push(body);
      return jsonResponse(200, { id: "new-calendar" });
    },
  });

  const room =
    "Eng. &amp; Fisheries &lt;a href=&quot;https://example.com&quot;&gt;Lab&lt;/a&gt;";
  assert.ok(cards[0].includes(`<b style="font-weight: 500">${room}</b>`));
  assert.ok(cards[0].includes("FW 4102: Fish &amp; Wildlife &lt;Bio&gt;</h2>"));
  assert.ok(cards[0].includes(">Lab &amp; Field</b>"));
  assert.ok(events[0].description.includes(`>${room}</b>`));
  assert.ok(events[0].description.includes(">Lab &amp; Field</b>"));
  // Google reads these two fields as plain text.
  assert.equal(events[0].summary, "FW 4102: Fish & Wildlife <Bio>");
  assert.equal(
    events[0].location,
    'Eng. & Fisheries <a href="https://example.com">Lab</a>'
  );
});

// The downloaded file's content lines, checked for the line endings RFC 5545
// requires.
const icsLines = (ics) => {
  assert.doesNotMatch(ics, /(?<!\r)\n/);
  assert.ok(ics.endsWith("\r\n"));
  return ics.slice(0, -2).split("\r\n");
};

test("the .ics file is a valid iCalendar 2.0 file", () => {
  const { ics } = scheduleWithExams();
  const lines = icsLines(ics);

  assert.ok(lines.includes("VERSION:2.0"));
  assert.ok(
    lines.every((line) => /^[A-Z-]+[:;]\S/.test(line)),
    ics
  );
  assert.ok(lines.includes("X-WR-CALNAME:Class Calendar"));
  const stamps = lines.filter((line) => line.startsWith("DTSTAMP"));
  assert.equal(stamps.length, 3);
  stamps.forEach((stamp) => assert.match(stamp, /^DTSTAMP:\d{8}T\d{6}Z$/));
});

test("the .ics file puts class times in Chicago time", () => {
  const { ics } = exportedClass(SCHEDULES["a fall evening class"]);
  const lines = icsLines(ics);
  const event = lines.slice(lines.indexOf("BEGIN:VEVENT"));

  assert.deepEqual(event.slice(1, 5), [
    "DTSTART;TZID=America/Chicago:20260908T200000",
    "DTEND;TZID=America/Chicago:20260908T211500",
    "RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20261216T055900Z;BYDAY=TU,TH",
    "EXDATE;TZID=America/Chicago:20261126T200000",
  ]);
  // A TZID must be defined in the file that uses it.
  const timezone = lines.slice(
    lines.indexOf("BEGIN:VTIMEZONE"),
    lines.indexOf("END:VTIMEZONE")
  );
  assert.ok(timezone.includes("TZID:America/Chicago"));
  assert.ok(lines.indexOf("END:VTIMEZONE") < lines.indexOf("BEGIN:VEVENT"));
});

test("the .ics file keeps each meeting's saved UID", () => {
  const { exported, ics } = exportedClass(SCHEDULES["a fall evening class"]);

  assert.ok(icsLines(ics).includes(`UID:${exported.calendarStrings.uID}`));
});

test("the .ics file dates daylight saving by the rules of each era", () => {
  const { ics } = exportedClass(SCHEDULES["a fall evening class"]);
  const lines = icsLines(ics);
  const starts = lines
    .slice(lines.indexOf("BEGIN:VTIMEZONE"), lines.indexOf("END:VTIMEZONE"))
    .filter((line) => /^(DTSTART|RRULE)/.test(line));

  assert.deepEqual(starts, [
    "DTSTART:19870405T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU;UNTIL=20060402T080000Z",
    "DTSTART:19871025T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU;UNTIL=20061029T070000Z",
    "DTSTART:20070311T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "DTSTART:20071104T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
  ]);
});

test("the .ics file escapes punctuation in class names, types and rooms", () => {
  const context = vm.createContext({ console: { log: () => {} } });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  context.meeting = {
    ...COURSE,
    courseName: "ARTS 1001",
    prettyName: "Drawing, Painting; Print",
    meetingType: "Lecture, Studio",
    room: "Regis Center, West \\ E110",
    calendarStrings: { dtStart: "20270119T132500", dtEnd: "20270119T141500" },
    term: "1273",
    courseNum: "54321",
  };
  const lines = icsLines(
    vm.runInContext(
      "portableToIcsBlob({ courses: [], additionalMeetings: [meeting] })",
      context
    )
  );

  assert.ok(lines.includes("LOCATION:Regis Center\\, West \\\\ E110"));
  assert.ok(lines.includes("SUMMARY:ARTS 1001: Drawing\\, Painting\\; Print"));
  assert.ok(lines.includes("DESCRIPTION:Lecture\\, Studio"));
});

test("the .ics file folds lines longer than 75 octets and keeps their text", () => {
  const context = vm.createContext({ console: { log: () => {} } });
  ["calendar/utils/date.js", "calendar/utils/icsFile.js"].forEach((path) =>
    vm.runInContext(extensionScript(path), context)
  );
  // a class meeting every weekday skips all five days of spring break
  const springBreak = [8, 9, 10, 11, 12].map(
    (day) => `202703${String(day).padStart(2, "0")}T091500`
  );
  context.course = {
    ...COURSE,
    courseName: "SPAN 1022",
    prettyName:
      "Español para principiantes: conversación, composición y cultura del mundo hispanohablante",
    // 4 octets a character after the 9 of "LOCATION:", so octet 75 is inside one
    room: "🌎".repeat(20),
    calendarStrings: {
      ...COURSE.calendarStrings,
      rRule: "FREQ=WEEKLY;WKST=SU;UNTIL=20270507T235900;BYDAY=MO,TU,WE,TH,FR",
      exDates: springBreak,
      uID: "1273-54321@umn.lol",
    },
  };
  const file = vm.runInContext(
    "portableToIcsBlob({ courses: [course], additionalMeetings: [] })",
    context
  );
  const physicalLines = file.split("\r\n");

  physicalLines.forEach((line) => {
    const octets = Buffer.from(line);
    assert.ok(octets.length <= 75, `${octets.length} octets: ${line}`);
    // half of a character on each side of a fold is lost when the file is saved
    assert.equal(octets.toString(), line);
  });
  // a reader joins a line starting with a space to the one before it
  const unfolded = file.replaceAll("\r\n ", "").split("\r\n");
  assert.ok(
    unfolded.includes(`EXDATE;TZID=America/Chicago:${springBreak.join(",")}`)
  );
  assert.ok(
    unfolded.includes(
      "SUMMARY:SPAN 1022: Español para principiantes: conversación\\, composición y cultura del mundo hispanohablante"
    )
  );
  assert.ok(unfolded.includes(`LOCATION:${"🌎".repeat(20)}`));
});
