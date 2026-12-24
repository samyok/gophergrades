const MONTH_NAMES = [
  "December",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Parses date string into Date object using specified format
 * @param {string} dateString
 * @param {string} format Options: "yyyymmmdd", "yyyy-mm-dd"
 * @returns {Date}
 */
const parseDate = (dateString, format) => {
  if (format === "yyyymmdd") {
    let year = dateString.slice(0, 4);
    let month = dateString.slice(4, 6);
    let day = dateString.slice(6, 8);
    return new Date(Date.UTC(year, month - 1, day));
  } else if (format === "yyyy-mm-dd") {
    let [year, month, day] = dateString.split("-");
    return new Date(Date.UTC(year, month - 1, day));
  } else if (format === "mm/dd/yyyy") {
    {
      let [month, day, year] = dateString.split("/");
      return new Date(Date.UTC(year, month - 1, day));
    }
  } else if (format === "yyyymmddhhmmss") {
    let year = dateString.slice(0, 4);
    let month = dateString.slice(4, 6);
    let day = dateString.slice(6, 8);
    let hour = dateString.slice(8, 10);
    let min = dateString.slice(10, 12);
    let sec = dateString.slice(12, 14);
    return new Date(Date.UTC(year, month - 1, day, hour, min, sec));
  } else {
    throw new Error(
      `parseDate() was passed unrecognized format string "${format}"`
    );
  }
};

/**
 * Formats Date object into date string using specified format
 * @param {Date} date
 * @param {string} format Options: "yyyymmdd", "yyyy-mm-dd", "yyyymmddhhmmss"
 * @returns {string} // yyyy-mm-dd
 *  */
const formatDate = (date, format) => {
  let year = date.getUTCFullYear(); // utc to remove annoying timezone shift
  let month = date.getUTCMonth() + 1; // why is january 0????
  let day = date.getUTCDate();
  let hours = date.getUTCHours();
  let mins = date.getUTCMinutes();
  let secs = date.getUTCSeconds();

  const pad = (input, width) => {
    return ("0".repeat(width) + input).slice(-width);
  };

  if (format === "yyyy-mm-dd") {
    return [year, pad(month, 2), pad(day, 2)].join("-");
  } else if (format === "yyyymmdd") {
    return [year, pad(month, 2), pad(day, 2)].join("");
  } else if (format === "mm/dd/yyyy") {
    return [pad(month, 2), pad(day, 2), year].join("/");
  } else if (format === "yyyymmddhhmmss") {
    return [
      year,
      pad(month, 2),
      pad(day, 2),
      pad(hours, 2),
      pad(mins, 2),
      pad(secs, 2),
    ];
  } else if (format === "Month dd, yyyy") {
    return `${MONTH_NAMES[month]} ${day}, ${year}`;
  } else {
    throw new Error(
      `formatDate() was passed unrecognized format string "${format}"`
    );
  }
};

/**
 * Returns a Date object for the Sunday in the same week as date
 * @param {Date} date
 * @returns {Date}
 */
const sundayThisWeek = (date) => {
  let result = new Date(date.getTime()); // make a copy
  result.setUTCDate(result.getUTCDate() - result.getUTCDay()); // dates here are UTC midnights
  return result;
};

/**
 * Util: given a string of format "Su--WThF-", returns an array of 7 booleans representing which days of the week are represented
 * @param {string} daysOfWeekString
 * @returns {Array<boolean>} Sunday is index 0, Monday 1, etc.
 */
const daysOfWeekToArray = (daysOfWeekString) => {
  let patterns = [/S([^a]||$)/, /M/, /T[^h]/, /W/, /Th/, /F/, /Sa/];
  return patterns.map((p) => !(daysOfWeekString.search(p) === -1)); // this is so fancy
};

/**
 * Util: turn array of 7 bools into string of days of week
 * @param {boolean[]} daysOfWeek index 0 is Sunday, index 6 is Saturday
 * @param {string} format "MO," or "Monday, " (encodes day names and delimiter)
 * @returns {string} format: "SU,TU,WE,FR,SA" for instance
 */
let formatDaysOfWeek = (daysOfWeek, format) => {
  let weekdayNames;
  let delimiter;
  if (format === "MO,") {
    weekdayNames = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
    delimiter = ",";
  } else if (format === "Monday, ") {
    // there's gotta be a better way than this to support different formats
    weekdayNames = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    delimiter = ", ";
  } else {
    throw new Error(
      `formatDaysOfWeek() was passed unrecognized format string "${format}"`
    );
  }
  let includedDays = [];
  for (let d = 0; d < 7; d++) {
    if (daysOfWeek[d]) {
      includedDays.push(weekdayNames[d]);
    }
  }
  return includedDays.join(delimiter);
};

const rrToDate = (dateString) => {
  // 20230118T143000
  // to
  // 2023-01-18T14:30:00

  let year = dateString.slice(0, 4);
  let month = dateString.slice(4, 6);
  let day = dateString.slice(6, 8);
  let hour = dateString.slice(9, 11);
  let min = dateString.slice(11, 13);
  let sec = dateString.slice(13, 15);
  return new Date(Date.UTC(year, month - 1, day, hour, min, sec));
};

const CHICAGO_CLOCK = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

/**
 * How far the clock in Chicago is from UTC at the given moment
 * @param {Date} date
 * @returns {number} milliseconds, negative because Chicago is behind UTC
 */
const chicagoUtcOffset = (date) => {
  const clock = Object.fromEntries(
    CHICAGO_CLOCK.formatToParts(date).map(({ type, value }) => [type, value])
  );
  return (
    Date.UTC(
      clock.year,
      clock.month - 1,
      clock.day,
      clock.hour,
      clock.minute,
      clock.second
    ) - date.getTime()
  );
};

/**
 * Turns a Chicago date-time into the same moment in UTC
 * @param {string} dateString Chicago time, e.g. "20261214T235900"
 * @returns {string} UTC time, e.g. "20261215T055900Z"
 */
const chicagoToUtcString = (dateString) => {
  const clockTime = rrToDate(dateString).getTime();
  // The offset is looked up twice because the first guess can land on the
  // other side of a daylight saving change.
  const guess = clockTime - chicagoUtcOffset(new Date(clockTime));
  const utc = new Date(clockTime - chicagoUtcOffset(new Date(guess)));
  return utc.toISOString().replace(/[-:]|\.\d{3}/g, "");
};
