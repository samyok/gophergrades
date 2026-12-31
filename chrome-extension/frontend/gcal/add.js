/* global rrule */

const EVENT_WATERMARK =
  "<p>This event was created using the Gopher Grades extension! Download at <a href='https://umn.lol'>umn.lol</a>.</p>";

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

/**
 * Escapes text for use in HTML, as element content or a quoted attribute value
 * @param {string} text
 * @returns {string}
 */
const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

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
  // Nothing is saved until the "Add Classes to Calendar" button on MyU is used,
  // e.g. when this page is opened from a bookmark or after a reinstall.
  if (!cal) {
    document.querySelector("#initial-screen").classList.add("hidden");
    document.querySelector("#no-schedule-screen").classList.remove("hidden");
    return;
  }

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
 * Paints a card in an event colour, with the text colour that is readable on it
 * @param {HTMLElement} card
 * @param {{background: string, foreground: string}} color
 */
const setCardColor = (card, color) => {
  card.style.setProperty("--event-color", color.background);
  card.style.setProperty("--event-text-color", color.foreground);
};

/**
 * Takes a bundle for a course, then returns a new card HTMLElement for that course
 * @param {Array<classObj>} bundle
 * @param {string} courseNum
 * @returns {ChildNode}
 */
const createCardElement = (bundle, courseNum) => {
  const courseName = escapeHtml(bundle[0].courseName);
  const cardId = courseName.replace(/\s/g, "-");
  const prettyName = escapeHtml(bundle[0].prettyName);

  // add in details for lecture AND lab/discussion if applicable (using the bundle)
  const infoSection = bundle
    .map((meeting) => {
      const { rRule, dtStart } = meeting.calendarStrings;
      const when = rRule
        ? new rrule.RRule(rrule.RRule.parseString(rRule)).toText()
        : `on ${SINGLE_DATE.format(rrToDate(dtStart))}`;

      return `<p class="event-time"><b style="font-weight: 600">${escapeHtml(
        meeting.meetingType
      )}</b>: ${meetingTime(meeting)} ${when} in <b style="font-weight: 500">${escapeHtml(
        meeting.room
      )}</b></p>`;
    })
    .join("");
  const colorId = currentColor++ % colors.event.length;
  const color = colors.event[colorId];
  bundleColors[courseNum] = colorId;

  // convert the html string into an actual html element
  let htmlText = `
    <div class="event card" id="${cardId}-card">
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
  setCardColor(el, color);
  // add event listeners to the color picker
  el.querySelectorAll(".color-picker .color").forEach((colorEl) => {
    colorEl.addEventListener("change", () => {
      const selectedId = parseInt(colorEl.value);
      setCardColor(el, colors.event[selectedId]);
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

const addToGoogleCalendar = async () => {
  const token = await getCalendarToken();
  document.querySelector("#initial-screen").classList.add("hidden");
  document.querySelector("#loading-screen").classList.remove("hidden");
  // The button that had focus is hidden now, so focus moves to the new heading.
  document.querySelector("#loading-screen h1").focus();
  const setLoadingMessage = (message) => {
    document.querySelector("#loading-screen .subtitle").textContent = message;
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
    ).catch(console.error);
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
    const courseName = bundle[0].courseName;
    const prettyName = bundle[0].prettyName;

    // once per class: a screen reader reads every write to the status line
    setLoadingMessage(
      `Adding classes to calendar... (${i + 1}/${classes.length})`
    );

    // weekly meetings and single-date ones (e.g. exams), as in the .ics file
    for (let j = 0; j < bundle.length; j++) {
      // a single-date meeting (e.g. an exam) has no rRule and does not repeat
      const recurrences = calendarRecurrence(bundle[j].calendarStrings);
      const event = {
        start: {
          dateTime: rrToDate(bundle[j].calendarStrings.dtStart)
            .toISOString()
            .replace("Z", ""),
          timeZone: "America/Chicago",
        },
        end: {
          dateTime: rrToDate(bundle[j].calendarStrings.dtEnd)
            .toISOString()
            .replace("Z", ""),
          timeZone: "America/Chicago",
        },
        summary: `${courseName}: ${prettyName}`,
        description:
          `<p><b style="font-weight: 500">${escapeHtml(bundle[j].meetingType)}</b>: ${meetingTime(bundle[j])} in <b style="font-weight: 400">${escapeHtml(bundle[j].room)}</b></p>` +
          EVENT_WATERMARK,
        colorId: (colorId + 1).toString(),
        ...(recurrences.length > 0 && { recurrence: recurrences }),
        location: bundle[j].room,
      };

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

// Firefox has no chrome.identity.getAuthToken, so Google sign-in cannot work
// there; the .ics download is the way to add the classes.
if (!chrome.identity?.getAuthToken) {
  document.body.classList.add("no-google");
  document.querySelector("#ics").className = "btn primary";
}

const addButton = document.querySelector("#add");
addButton.addEventListener("click", async () => {
  const errorMessage = document.querySelector("#add-error");
  errorMessage.classList.add("hidden");
  // Each click starts an import, so the button takes no more clicks while one
  // is running, including while Google sign-in is still open.
  addButton.disabled = true;
  try {
    await addToGoogleCalendar();
  } catch (error) {
    console.error(error);
    document.querySelector("#loading-screen").classList.add("hidden");
    document.querySelector("#initial-screen").classList.remove("hidden");
    addButton.disabled = false;
    addButton.focus();
    errorMessage.textContent = `Couldn't finish adding your classes to Google Calendar. Check Google Calendar for anything already added before trying again, or download the .ics file instead. (${error.message})`;
    errorMessage.classList.remove("hidden");
  }
});

document.querySelector("#ics").addEventListener("click", () => {
  fileDownload(portableToIcsBlob(cal));
});
