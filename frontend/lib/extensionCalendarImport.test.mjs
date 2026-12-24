import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const extensionScript = (path) =>
  readFileSync(
    new URL(`../../chrome-extension/${path}`, import.meta.url),
    "utf8"
  );

const SCRIPTS = [
  "calendar/utils/date.js",
  "frontend/gcal/colors.js",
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
// clicks "Continue with Google" and returns what the page shows afterwards.
// `token` is what Google sign-in hands back; `google` answers each API call.
const importClasses = async ({ token, google, course = COURSE }) => {
  const elements = {};
  const element = (selector) => {
    elements[selector] ??= {
      hidden: selector === "#loading-screen" || selector === "#add-error",
      checked: true,
      textContent: "",
      listeners: {},
      classList: {
        add: () => {
          elements[selector].hidden = true;
        },
        remove: () => {
          elements[selector].hidden = false;
        },
      },
      addEventListener: (type, listener) => {
        elements[selector].listeners[type] = listener;
      },
      appendChild: () => {},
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
      createElement: () => ({
        content: { firstChild: { querySelectorAll: () => [] } },
      }),
    },
    rrule: {
      RRule: class {
        static parseString() {}

        toText() {
          return "every week";
        }
      },
    },
    chrome: {
      runtime: {},
      storage: {
        local: {
          get: (keys, callback) =>
            setImmediate(() => callback({ cal: { courses: [course] } })),
        },
      },
      identity: { getAuthToken: (options, callback) => callback(token) },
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

  await element("#add").listeners.click({});

  return {
    requests,
    openedUrl: location.href,
    reviewScreenShown: !element("#initial-screen").hidden,
    loadingScreenShown: !element("#loading-screen").hidden,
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
    error: null,
  });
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
    error:
      "Couldn't finish adding your classes to Google Calendar. Check Google Calendar for anything already added before trying again, or download the .ics file below. (Insufficient authentication scopes.)",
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
    error:
      "Couldn't finish adding your classes to Google Calendar. Check Google Calendar for anything already added before trying again, or download the .ics file below. (Google sign-in was cancelled.)",
  });
});

// Imports a weekly class whose last meeting is on `lastDay` (yyyymmdd) and
// returns the moment Google is told the repeat ends.
const importedRepeatEnd = async (lastDay) => {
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

  assert.equal(events.length, 1);
  const [, rule, until] = events[0].recurrence[0].match(
    /^RRULE:(.*UNTIL=)(\d{8}T\d{6}Z)(?=;|$)/
  );
  assert.equal(rule, "FREQ=WEEKLY;WKST=SU;UNTIL=");
  return new Date(
    until.replace(
      /(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/,
      "$1-$2-$3T$4:$5:$6Z"
    )
  );
};

// Chicago is 6 hours behind UTC in December and 5 hours behind in May.
[
  { term: "fall", lastDay: "20261214", date: "2026-12-14", offset: "-06:00" },
  { term: "spring", lastDay: "20270503", date: "2027-05-03", offset: "-05:00" },
].forEach(({ term, lastDay, date, offset }) => {
  test(`a ${term} class keeps its last meeting at every start time`, async () => {
    const repeatEnd = await importedRepeatEnd(lastDay);

    for (let hour = 0; hour < 24; hour++) {
      const lastMeeting = new Date(
        `${date}T${String(hour).padStart(2, "0")}:30:00${offset}`
      );
      assert.ok(
        lastMeeting <= repeatEnd,
        `${hour}:30 meeting on ${date} is after the repeat ends`
      );
    }
  });

  test(`a ${term} class does not repeat past its last day`, async () => {
    const repeatEnd = await importedRepeatEnd(lastDay);
    const nextDay = new Date(`${date}T00:00:00${offset}`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    assert.ok(repeatEnd < nextDay);
  });
});
