/**
 * Downloads a file `cal.ics` filled with contents `stringData` (as an iCalendar file)
 * @param {string} stringData
 */
function fileDownload(stringData) {
  // Create element with <a> tag
  const link = document.createElement("a");

  // Create a blog object with the file content which you want to add to the file
  const file = new Blob([stringData], { type: "text/calendar" });

  // Add file content in the object URL
  link.href = URL.createObjectURL(file);

  // Add file name
  link.download = "cal.ics";

  // Add click event to <a> tag to save file.
  link.click();
  URL.revokeObjectURL(link.href);
}

/**
 * Ensures numbers are 2 digits long
 * @param {number} n
 * @returns {string}
 */
function pad(n) {
  if (n < 10) return "0" + n;
  return n;
}

/**
 * Formats time as YYYYMMDDTHHMMSS
 * @param {number} hour
 * @param {number} min
 * @param {Date} date
 * @returns {string}
 */
function formatDateWithTime(hour, min, date) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(
    date.getUTCDate()
  )}T${pad(hour)}${pad(min)}00`;
}

/**
 * Formats datetime as YYYYMMDDTHHMMSSZ (UTC)
 * @param {Date} datetime
 * @returns {string}
 */
function formatDatetime(datetime) {
  return (
    `${datetime.getUTCFullYear()}${pad(datetime.getUTCMonth() + 1)}${pad(
      datetime.getUTCDate()
    )}` +
    `T${pad(datetime.getUTCHours())}${pad(datetime.getUTCMinutes())}${pad(
      datetime.getUTCSeconds()
    )}Z`
  );
}

/**
 * Formats an event's start and end, putting an end at or past midnight on the next day
 * @param {Object} start {"hour" : number, "min" : number}
 * @param {Object} end {"hour" : number, "min" : number}
 * @param {Date} date day the event starts on
 * @returns {Array<string>}
 */
function formatTimeRange(start, end, date) {
  const endDate = new Date(date);
  if (!isEarlier(start, end)) endDate.setUTCDate(endDate.getUTCDate() + 1);
  return [
    formatDateWithTime(start.hour, start.min, date),
    formatDateWithTime(end.hour, end.min, endDate),
  ];
}

/**
 * Gets start and end times for event (array of formatted strings)
 * Only the end time carries AM/PM, so the start is the latest matching clock time before the end
 * @param {string} timeRange // format: "hh:mm - hh:mm PM"
 * @param {Date} date
 * @returns {Array<string>}
 */
function getTimes(timeRange, date) {
  const [startStr, endStr] = timeRange.split(" - ");
  const end = parseTime(endStr);
  const morning = parseTime(`${startStr} AM`);
  const evening = parseTime(`${startStr} PM`);
  // a morning start is right only when the evening one would be after the end
  const start =
    isEarlier(morning, end) && !isEarlier(evening, end) ? morning : evening;
  return formatTimeRange(start, end, date);
}

/**
 * Creates the id of a calendar meeting (a repeating course or an additional meeting).
 * The same meeting gets the same id in every export, so a calendar app updates it instead of adding a copy
 * @param {Object} meeting its `term` and `courseNum` name the class section
 * @param {Array<string>} when what tells the meeting from the class's other meetings, e.g. its formatted start and end
 * @param {Set<string>} usedIds ids already given out in this export
 * @returns {string}
 */
const createUniqueId = ({ term, courseNum }, when, usedIds) => {
  const meetingId = `${term}-${courseNum}-${when.join("-")}`;
  let id = meetingId;
  // two meetings of a class at the same time (e.g. an exam in two rooms) are numbered
  for (let copy = 2; usedIds.has(id); copy++) id = `${meetingId}-${copy}`;
  usedIds.add(id);
  return `${id}@umn.lol`;
};

/**
 * Turns a single course into its full JSON representation
 * @param {Object} courseData
 * @param {Set<string>} [usedIds] event ids already given out in this export
 * @returns {Object} shallow copy of courseData with extra info requested by Samyok (will write documentation soon)
 */
const courseToExportJSON = (courseData, usedIds = new Set()) => {
  let result = Object.assign({}, courseData); // shallow copy

  let [startDate, endDate] = recurringGetTimes(
    courseData.timeRange,
    courseData.firstDate
  ); // date is exact first day of class
  const [firstDay, lastDay] = courseData.dateRange;
  let recurrenceEndDate = formatDateWithTime(23, 59, lastDay);
  let daysOfWeekString = formatDaysOfWeek(courseData.daysOfWeek, "MO,");
  let eventStartTime = parseTime(courseData.timeRange.split(" - ")[0]);
  // the listed first day and the weekdays stay the same when the first meeting is cancelled; `firstDate` moves
  let listedTimes = recurringGetTimes(courseData.timeRange, firstDay);

  result.calendarStrings = {
    // a class that meets on a single date does not repeat
    ...(firstDay < lastDay && {
      rRule: `FREQ=WEEKLY;WKST=SU;UNTIL=${recurrenceEndDate};BYDAY=${daysOfWeekString}`,
    }),
    exDates: [], // to be populated just below
    dtStart: startDate,
    dtEnd: endDate,
    dtStamp: formatDatetime(new Date()),
    uID: createUniqueId(
      courseData,
      [...listedTimes, daysOfWeekString.replaceAll(",", "")], // a bare comma is not allowed in a UID
      usedIds
    ),
  };

  for (const excludedDate of courseData.excludedDates) {
    let exDateString = formatDateWithTime(
      eventStartTime.hour,
      eventStartTime.min,
      excludedDate
    );
    result.calendarStrings.exDates.push(exDateString);
  }

  return result;
};

/**
 * Used solely for additional/outlier meetings. Converts into full JSON representation for calendar export
 * @param {Object} meeting
 * @param {Set<string>} [usedIds] event ids already given out in this export
 * @returns {Object}
 */
const meetingToExportJSON = (meeting, usedIds = new Set()) => {
  let result = Object.assign({}, meeting); // shallow copy

  let [startDate, endDate] = getTimes(meeting.timeRange, meeting.date);
  result.calendarStrings = {
    dtStart: startDate,
    dtEnd: endDate,
    dtStamp: formatDatetime(new Date()),
    uID: createUniqueId(meeting, [startDate, endDate], usedIds),
  };

  return result;
};

/**
 * Parse "hh:mm pm" into a object with hours and mins
 * @param {string} timeString
 * @returns {Object} {"hour" : number, "min" : number}
 */
const parseTime = (timeString) => {
  // takes format "hh:mm pm"
  let [hhmm, ampm] = timeString.split(" ");
  let [hour, min] = hhmm.split(":").map((s) => Number(s)); // parse hhmm into ints
  hour = hour % 12; // have to reduce out that 12am is actually 0:00
  if (ampm == "PM") {
    hour += 12;
  }
  return { hour: hour, min: min };
};

/**
 * Turns a "hh:mm pm - hh:mm pm" and Date object into an array of 2 ICS-formatted datetime strings
 * @param {string} timeRange "hh:mm pm - hh:mm pm"
 * @param {Date} day Only its date is used, not the time
 * @returns {Array<string>} contains ICS-formatted string of the time and date
 */
const recurringGetTimes = (timeRange, day) => {
  const [start, end] = timeRange.split(" - ").map(parseTime);
  return formatTimeRange(start, end, day);
};

/**
 * @param {Object} time {"hour" : number, "min" : number}
 * @param {Object} other {"hour" : number, "min" : number}
 * @returns {boolean} whether `time` is earlier in the day than `other`
 */
const isEarlier = (time, other) =>
  time.hour * 60 + time.min < other.hour * 60 + other.min;

const icsHeader = [
  "BEGIN:VCALENDAR",
  "PRODID:-//GopherGrades//Classes//EN",
  "VERSION:2.0",
  "CALSCALE:GREGORIAN",
  "METHOD:PUBLISH",
  "X-WR-CALNAME:Class Calendar",
  "X-WR-TIMEZONE:America/Chicago",
  "BEGIN:VTIMEZONE",
  "TZID:America/Chicago",
  // US daylight saving rules before the 2007 change
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:-0600",
  "TZOFFSETTO:-0500",
  "TZNAME:CDT",
  "DTSTART:19870405T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU;UNTIL=20060402T080000Z",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:-0500",
  "TZOFFSETTO:-0600",
  "TZNAME:CST",
  "DTSTART:19871025T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU;UNTIL=20061029T070000Z",
  "END:STANDARD",
  // US daylight saving rules since 2007
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:-0600",
  "TZOFFSETTO:-0500",
  "TZNAME:CDT",
  "DTSTART:20070311T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:-0500",
  "TZOFFSETTO:-0600",
  "TZNAME:CST",
  "DTSTART:20071104T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

/**
 * Escapes text for an .ics TEXT value such as SUMMARY or LOCATION
 * @param {string} text
 * @returns {string}
 */
const escapeIcsText = (text) =>
  String(text)
    .replace(/[\\;,]/g, (character) => `\\${character}`)
    .replace(/\r?\n/g, "\\n");

/**
 * The title of a class's calendar events, in the .ics file and in Google Calendar
 * @param {Object} meeting a course or additional meeting from `dataToExportJSON()`
 * @returns {string} e.g. "CSCI 2021: Machine Architecture and Organization"
 */
const calendarEventTitle = (meeting) =>
  `${meeting.courseName}: ${meeting.prettyName}`;

/**
 * The lines of one .ics event, with its times in Chicago time
 * @param {Object} meeting a course or additional meeting from `dataToExportJSON()`
 * @returns {Array<string>}
 */
const meetingToIcsLines = (meeting) => {
  const { dtStart, dtEnd, uID } = meeting.calendarStrings;
  return [
    "BEGIN:VEVENT",
    `DTSTART;TZID=America/Chicago:${dtStart}`,
    `DTEND;TZID=America/Chicago:${dtEnd}`,
    ...calendarRecurrence(meeting.calendarStrings),

    `LOCATION:${escapeIcsText(meeting.room)}`,
    `SUMMARY:${escapeIcsText(calendarEventTitle(meeting))}`,
    // the meeting type goes in the description, as in the Google import
    ...(meeting.meetingType
      ? [`DESCRIPTION:${escapeIcsText(meeting.meetingType)}`]
      : []),
    `DTSTAMP:${formatDatetime(new Date())}`,
    `UID:${uID}`,
    "END:VEVENT",
  ];
};

// a class listed for one date that MyU's week view does not show on that date
const isCancelledSingleDate = ({
  dateRange: [firstDay, lastDay],
  excludedDates,
}) => firstDay >= lastDay && excludedDates.length > 0;

/**
 * Turns scrapeASemester output into a big JSON object containing all the data for easy future use
 * @param {Object} scrapedData // given by scrapeASemester
 * @returns {Object} fullCalendarData
 */
const dataToExportJSON = (scrapedData) => {
  let result = { courses: [], additionalMeetings: [] };
  const usedIds = new Set();
  for (const courseInfo of scrapedData.coursesInfo) {
    if (isCancelledSingleDate(courseInfo)) continue;
    result.courses.push(courseToExportJSON(courseInfo, usedIds));
  }
  for (const meeting of scrapedData.additionalMeetings) {
    result.additionalMeetings.push(meetingToExportJSON(meeting, usedIds));
  }
  return result;
};

/**
 * @param {string} character a single code point
 * @returns {number} how many octets it takes in UTF-8
 */
const utf8Length = (character) => {
  const codePoint = character.codePointAt(0);
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  return codePoint < 0x10000 ? 3 : 4;
};

const ICS_LINE_OCTETS = 75;

/**
 * Folds an .ics line longer than 75 octets, as RFC 5545 requires:
 * the rest goes on following lines that each start with a space, never splitting a character
 * @param {string} line
 * @returns {string}
 */
const foldIcsLine = (line) => {
  let folded = "";
  let octets = 0;
  for (const character of line) {
    const size = utf8Length(character);
    if (octets + size > ICS_LINE_OCTETS) {
      folded += "\r\n ";
      octets = 1; // the leading space counts
    }
    folded += character;
    octets += size;
  }
  return folded;
};

// /**
//  * Given a JSON object from `dataToExportJSON()`, format it into an .ics file (as a string)
//  * @param {Object} portable
//  * @return {string} The full .ics file text
//  */
function portableToIcsBlob(portable) {
  return [
    ...icsHeader,
    ...portable.courses.flatMap(meetingToIcsLines),
    ...portable.additionalMeetings.flatMap(meetingToIcsLines),
    "END:VCALENDAR",
    "",
  ]
    .map(foldIcsLine)
    .join("\r\n");
}
