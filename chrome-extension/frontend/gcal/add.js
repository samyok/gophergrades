/* global rrule */

EVENT_WATERMARK =
  "<p>This event was created using the GopherGrades extension! Download at <a href='https://umn.lol'>umn.lol</a>.</p>";
DASHBOARD_URL = "https://dash.umn.lol/api/send";
DASHBOARD_ID = "22f6733b-ad28-4934-a703-1c1ea4c0e4fc";

// #############################################################
// figure out the canonical/proper way to import these:
// #############################################################
// from calendar.js (? maybe import from elsewhere?)
/**
 * Turns template string into an actual html element
 * @param {string} html
 * @returns {ChildNode}
 */
const htmlToElement = (html) => {
  const template = document.createElement("template");
  html = html.trim(); // Never return a text node of whitespace as the result
  template.innerHTML = html;
  return template.content.firstChild;
};

// #######################
// Again, should figure out how to import properly .__.
// #######################
/**
 * The complete classObj
 * @typedef {Object} classObj
 * @property {string} courseName
 * @property {string} courseNum
 * @property {string} sectionID
 * @property {string} prettyName
 * @property {string} meetingType
 * @property {string} timeRange
 * @property {string} room
 * @property {string} daysOfWeek
 * @property {string} excludedDates
 * @property {string} dateRange
 * @property {string} firstDate
 * @property {string} calendarStrings
 */

let bundles = {},
  bundleColors = {};
/**
 * Bundles together all the meetings for each class into lil arrays, which themselves go in a dict
 * e.g. bundles 2041 lecture together with 2041 lab
 * @param {Array<classObj>} classes
 * @returns {Object<key: string, classObj[]>} dict of "bundle" lists
 */
const unifyClasses = (classes) => {
  let bundles = {};
  classes.forEach((meeting) => {
    if (bundles[meeting.courseName] == null) {
      bundles[meeting.courseName] = [];
    }
    bundles[meeting.courseName].push(meeting);
  });
  return bundles; // future enhancement: order the bundles: display lecture first, then lab/discussion
};

let cal;
chrome.storage.local.get(["cal"], (result) => {
  cal = result.cal;
  console.log(cal);

  // add cards for each class: its weekly meetings, then its single-date ones (e.g. exams)
  const classes = [...cal.courses, ...(cal.additionalMeetings ?? [])];
  bundles = unifyClasses(classes);
  Object.keys(bundles).forEach((courseNum) => {
    // each bundle is one course, e.g. CSCI 2021 (lecture and lab)
    addCard(bundles[courseNum], courseNum);
  });
});

const colorPicker = (name, selectedId) =>
  colors.event
    .map(
      (color, index) =>
        `<input type="radio" class="color" name="${name}" value="${index}" aria-label="${
          color.name
        }" style="background-color: ${color.background}"${
          index === selectedId ? " checked" : ""
        }>`
    )
    .join("");

let currentColor = 1;

// The day of a single-date meeting, e.g. "Thu, Feb 18". `rrToDate` puts the
// Chicago clock time in UTC, so the day is read back in UTC.
const SINGLE_DATE = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const CLOCK_TIME = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/**
 * The time of a meeting as the weekly ones have it, e.g. "05:00 PM - 06:30 PM".
 * MyU writes AM/PM once for a single-date meeting ("05:00 - 06:30 PM").
 * @param {classObj} meeting
 * @returns {string}
 */
const meetingTime = (meeting) => {
  const { rRule, dtStart, dtEnd } = meeting.calendarStrings;
  if (rRule) return meeting.timeRange;
  return [dtStart, dtEnd]
    .map((time) => CLOCK_TIME.format(rrToDate(time)))
    .join(" - ");
};

/**
 * Takes a bundle for a course, then returns a new card HTMLElement for that course
 * @param {Array<classObj>} bundle
 * @param {string} courseNum
 * @returns {ChildNode}
 */
const createCardElement = (bundle, courseNum) => {
  const courseName = bundle[0].courseName;
  const cardId = courseName.replace(/\s/g, "-");
  const prettyName = bundle[0].prettyName;

  // add in details for lecture AND lab/discussion if applicable (using the bundle)
  const infoSection = bundle
    .map((meeting) => {
      const { rRule, dtStart } = meeting.calendarStrings;
      const when = rRule
        ? new rrule.RRule(rrule.RRule.parseString(rRule)).toText()
        : `on ${SINGLE_DATE.format(rrToDate(dtStart))}`;

      return `<p class="event-time"><b style="font-weight: 500">${
        meeting.meetingType
      }</b>: ${meetingTime(meeting)} ${when} in <b style="font-weight: 400">${
        meeting.room
      }</b></p>`;
    })
    .join("");
  const colorId = currentColor++ % colors.event.length;
  const color = colors.event[colorId];
  bundleColors[courseNum] = colorId;

  // convert the html string into an actual html element
  let htmlText = `
    <div class="event card" style="--event-color: ${
      color.background
    }" id="${cardId}-card">
        <div class="title">
            <h2 class="event-title">${courseName}: ${prettyName}</h2>
            <div class="color-switcher-container">
                <button class="color-switcher" aria-label="Change color for ${courseName}">
                    <div class="color current-color"></div>
                    <div class="arrow down"></div>
                </button>
                <div class="color-picker" role="radiogroup" aria-label="Color for ${courseName}">
                    ${colorPicker(`${cardId}-color`, colorId)}
                </div>
            </div>
        </div>
        ${infoSection}
    </div>`;
  const el = htmlToElement(htmlText);
  // add event listeners to the color picker
  el.querySelectorAll(".color-picker .color").forEach((colorEl) => {
    colorEl.addEventListener("change", () => {
      const selectedId = parseInt(colorEl.value);
      el.style.setProperty(
        "--event-color",
        colors.event[selectedId].background
      );
      bundleColors[courseNum] = selectedId;
    });
  });
  return el;
};

/**
 *
 * @param {Object} bundle
 * @param {string} courseNum
 */
const addCard = (bundle, courseNum) => {
  const parentDiv = document.querySelector(".events");
  const newCard = createCardElement(bundle, courseNum);
  parentDiv.appendChild(newCard);
};

const getCalendarToken = () => {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (token) resolve(token);
      else
        reject(
          new Error(
            chrome.runtime.lastError?.message || "Google sign-in was cancelled."
          )
        );
    });
  });
};

const googleApi = async (url, token, body, method = "POST") => {
  // return {};
  const response = await fetch(url, {
    method: method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(
      error?.message || `Google Calendar returned error ${response.status}.`
    );
  }
  return response.json();
};

const trackEvent = (name, data = {}) => {
  fetch(DASHBOARD_URL, {
    method: "POST",
    body: JSON.stringify({
      payload: {
        hostname: window.location.hostname,
        language: navigator.language,
        referrer: document.referrer,
        screen: `${window.screen.width}x${window.screen.height}`,
        title: document.title,
        url: window.location.pathname,
        website: DASHBOARD_ID,
        name: name,
        data: {
          foo: "bar",
        },
      },
      type: "event",
    }),
  })
    .then((r) => r.json())
    .then(console.log);
};

const addToGoogleCalendar = async () => {
  const token = await getCalendarToken();
  console.log(bundles, bundleColors);
  document.querySelector("#initial-screen").classList.add("hidden");
  document.querySelector("#loading-screen").classList.remove("hidden");
  const setLoadingMessage = (message) => {
    document.querySelector("#loading-screen .subtitle").innerHTML = message;
  };

  const createNewCalendar = document.querySelector("#new-calendar")?.checked;
  let calendarId;
  if (createNewCalendar) {
    setLoadingMessage("Creating calendar...");

    const createdCalendar = await googleApi(
      "https://www.googleapis.com/calendar/v3/calendars",
      token,
      {
        summary: "UMN.LOL Schedule",
      }
    );

    setLoadingMessage("Adding calendar to calendar list...");
    console.log(createdCalendar);

    // Google already lists a calendar for the account that created it. This
    // only sets its color, so a failure here does not stop the import.
    await googleApi(
      `https://www.googleapis.com/calendar/v3/users/me/calendarList`,
      token,
      {
        id: createdCalendar.id,
        colorId: "6", // color id of the calendar, it is 6 for now -- we could let them pick from colors.calendar.
        selected: true,
      }
    ).then(() => console.log("added calendar to calendar list"), console.error);
    calendarId = createdCalendar.id;
  } else {
    setLoadingMessage("Getting primary calendar...");
    // get primary calendar
    const calendar = await googleApi(
      "https://www.googleapis.com/calendar/v3/calendars/primary",
      token,
      undefined,
      "GET"
    );

    calendarId = calendar.id;
  }

  setLoadingMessage("Adding events to calendar...");

  // add events to calendar
  const classes = Object.keys(bundles);
  for (let i = 0; i < classes.length; i++) {
    const courseNum = classes[i];
    const bundle = bundles[courseNum];
    const colorId = bundleColors[courseNum];
    const color = colors.event[colorId];
    const courseName = bundle[0].courseName;
    const prettyName = bundle[0].prettyName;
    const cardId = courseName.replace(/\s/g, "-");

    // weekly meetings and single-date ones (e.g. exams), as in the .ics file
    const events = bundle;

    for (let j = 0; j < events.length; j++) {
      setLoadingMessage(
        `Adding classes to calendar... (${i + 1}/${classes.length})`
      );
      // a single-date meeting (e.g. an exam) has no rRule and does not repeat
      const { rRule, exDates } = events[j].calendarStrings;
      const recurrences = [];
      if (rRule) {
        recurrences.push(
          `RRULE:${rRule.replace(
            /UNTIL=([0-9]{8}T[0-9]{6})(?!Z)/,
            (match, until) => `UNTIL=${chicagoToUtcString(until)}`
          )}`
        );
        if (exDates.length > 0) {
          recurrences.push(`EXDATE;TZID=America/Chicago:${exDates.join(",")}`);
        }
      }
      const event = {
        start: {
          dateTime: rrToDate(events[j].calendarStrings.dtStart)
            .toISOString()
            .replace("Z", ""),
          timeZone: "America/Chicago",
        },
        end: {
          dateTime: rrToDate(events[j].calendarStrings.dtEnd)
            .toISOString()
            .replace("Z", ""),
          timeZone: "America/Chicago",
        },
        summary: `${courseName}: ${prettyName}`,
        description:
          `<p><b style="font-weight: 500">${events[j].meetingType}</b>: ${meetingTime(events[j])} in <b style="font-weight: 400">${events[j].room}</b></p>` +
          EVENT_WATERMARK,
        colorId: (colorId + 1).toString(),
        ...(recurrences.length > 0 && { recurrence: recurrences }),
        location: events[j].room,
      };

      console.log(event);
      // add event to calendar
      await googleApi(
        `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`,
        token,
        event
      );
    }
  }
  setLoadingMessage("Done!");
  location.href = "https://calendar.google.com/calendar/";
};

document.querySelector("#add").addEventListener("click", async (e) => {
  trackEvent("ext:adding_to_calendar", {
    bundles: bundles,
  });
  const errorMessage = document.querySelector("#add-error");
  errorMessage.classList.add("hidden");
  try {
    await addToGoogleCalendar();
  } catch (error) {
    console.error(error);
    document.querySelector("#loading-screen").classList.add("hidden");
    document.querySelector("#initial-screen").classList.remove("hidden");
    errorMessage.textContent = `Couldn't finish adding your classes to Google Calendar. Check Google Calendar for anything already added before trying again, or download the .ics file below. (${error.message})`;
    errorMessage.classList.remove("hidden");
  }
});

document.querySelector("#ics").addEventListener("click", async (e) => {
  blob = portableToIcsBlob(cal);
  console.log(blob);
  fileDownload(blob);
});
