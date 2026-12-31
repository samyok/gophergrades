/**
 * Some utilityish functions to scrape course data
 * The two functions work, but this alone is not yet very useful
 * Also the functions are still missing some features, (see commented-out lines in JSON objects)
 */

/**
 * Reads the meeting type (e.g. "Lecture", "Seminar") out of a meeting's details text
 * @param {string} classDetails // one line each for the type, the time range and the room
 * @returns {string} meetingType // "" if the details have no type line
 */
const scrapeMeetingType = (classDetails) => {
  const knownType = classDetails.match(/^(Lecture)|(Discussion)|(Laboratory)$/m);
  if (knownType) return knownType[0];

  // any other type: the line that is neither the time range (has a colon) nor the room (space-padded)
  const typeLine = classDetails
    .split("\n")
    .find((line) => line.trim() && !line.includes(":") && !/^ .* $/.test(line));
  return typeLine ? typeLine.trim() : "";
};

// The week the export starts from has no classes, so there is no term to export
class EmptyWeekError extends Error {}

/**
 * Scrapes a list of json objects containing all the meetings in a given week
 * Json includes course name, number, date (a single date!), time, room, etc.
 * @param {string} [dateString="today"] // a day during the week in question (Let's say the Sunday.), in format "yyyy-mm-dd", WITH DASHES. "today" gives the current week
 * @returns {Object} weekObject
 */
const weekToJSON = async (dateString = "today") => {
  if (dateString == "today") {
    dateString = formatDate(new Date(), "yyyy-mm-dd");
  }

  // appends the date info to our base url
  let baseURL =
    "https://www.myu.umn.edu/psp/psprd/EMPLOYEE/CAMP/s/WEBLIB_IS_DS.ISCRIPT1.FieldFormula.IScript_DrawSection?group=UM_SSS&section=UM_SSS_ACAD_SCHEDULE&pslnk=1&cmd=smartnav"; // the base url
  let url = baseURL.concat("&effdt=", dateString);

  // create a (queryable!) DOM element from the url
  var el = document.createElement("html");
  const response = await fetch(url);
  if (!response.ok) {
    // an error page has no classes on it, and would read as a week without any
    throw new Error(`[GG] week page failed to load (${response.status}) for url ${url}`);
  }
  el.innerHTML = await response.text();

  // parsing begins
  var synchronousMeetings = el.querySelector(".myu_calendar"); // HTML div containing only the classes with set days and times
  if (synchronousMeetings == null) {
    return {
      meetingObjects: [],
      sundayDate: sundayThisWeek(parseDate(dateString, "yyyy-mm-dd")),
    };
  }
  var meetingElements = synchronousMeetings.querySelectorAll(
    ".myu_calendar-class"
  ); // list of all the classes this week as HTML elems
  const meetingObjects = []; // list of json objects holding meeting data
  for (let meetingEl of meetingElements) {
    if (meetingEl.classList.contains("no-class")) {
      // sometimes a meetingEl marks when there are no classes in a day?
      continue;
    }

    // the text of the details, one line per <br>. (read from the nodes: `innerHTML` would give "&" as "&amp;")
    let classDetails = Array.from(
      meetingEl.querySelector(".myu_calendar-class-details").childNodes,
      (node) =>
        node.nodeName === "BR"
          ? "\n"
          : node.textContent.replace(/\n/g, "") // get rid of random newlines that are in there for some reason
    ).join("");
    let courseTitleScrape = meetingEl.querySelector(
      ".myu_calendar-class-name"
    ).innerText;

    meetingObjects.push({
      term: meetingEl.getAttribute("data-strm").trim(), // {string} // in format `xyyx', where `yy` is the year and `xx` = `13` is spring, `19` is fall
      courseNum: meetingEl.getAttribute("data-class-nbr").trim(), // {string}
      date: parseDate(meetingEl.getAttribute("data-fulldate"), "yyyymmdd"), // {Date}
      meetingType: scrapeMeetingType(classDetails), // {string}
      timeRange: classDetails.match(/.*:.*/m)[0], // {string}
      room: classDetails.match(/^ .* $/m)[0].trim(), // {string} // (room has leading and trailing space)
      courseName: meetingEl
        .querySelector(".myu_calendar-class-name-color-referencer")
        .innerText.trim(), // {string}
      institution: meetingEl.dataset.institution, // {string}
      prettyName: courseTitleScrape.match(/(?<=\d\) ).*/)[0].trim(), // {string} e.g. "Adv Programming Principles"
      sectionID: courseTitleScrape.match(/(?<=\()\d+(?=\))/)[0], // {string} e.g. "001" of "CSCI 2021 (001)"
    }); // {MeetingObject} spec
  }

  const weekObject = {
    meetingObjects: meetingObjects,
    sundayDate: sundayThisWeek(parseDate(dateString, "yyyy-mm-dd")),
  }; // {WeekObject} spec
  return weekObject;
};

/**
 * Scrapes general info on a class: session start, days of week, meeting times, location, etc
 * @param {string} term
 * @param {string} courseNum
 * @param {string} [institution="UMNTC"] // TODO: figure out institution codes for other campuses
 * @return {Array<Object>} one course object per time the class meets
 */
const generalClassInfo = async (term, courseNum, institution = "UMNTC") => {
  // example formatted url. note strm, institution, class_nbr
  // "https://www.myu.umn.edu/psp/psprd/EMPLOYEE/CAMP/s/WEBLIB_IS_DS.ISCRIPT1.FieldFormula.IScript_DrawSection?group=UM_SSS&section=UM_SSS_CLASS_DETAIL&cmd=smartnav&STRM=1233&INSTITUTION=UMNTC&CLASS_NBR=59662"
  const baseURL =
    "https://www.myu.umn.edu/psp/psprd/EMPLOYEE/CAMP/s/WEBLIB_IS_DS.ISCRIPT1.FieldFormula.IScript_DrawSection?group=UM_SSS&section=UM_SSS_CLASS_DETAIL&cmd=smartnav";
  let url = baseURL.concat("&STRM=", term, "&CLASS_NBR=", courseNum);
  // Special case for Rochester (needs both &INSTITUTION and &CAMPUS)
  if (institution == "UMNRO") {
    url = url.concat("&INSTITUTION=UMNTC&CAMPUS=", institution);
  } else {
    // General case for all other institutions
    url = url.concat("&INSTITUTION=", institution);
  }
  // set up element to parse
  var el = document.createElement("html");
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`[GG] class page failed to load (${response.status}) for url ${url}`);
  }
  el.innerHTML = await response.text();

  let table = el.querySelector("table.myu_panel-table.table.responsive").querySelector("tbody").querySelectorAll("tr");
  const courses = [];
  for (let row of table) {
    if (row.querySelector("[data-th='Days and Times']").innerText === "------- -") { // no meetings, no time range
      continue;
    }
    const course = rowToCourse(row, term, courseNum, institution);
    const sameTime = courses.find((other) => isSameTime(course, other));
    if (sameTime) {
      const [firstDay, lastDay] = course.dateRange;
      if (firstDay < sameTime.dateRange[0]) sameTime.dateRange[0] = firstDay;
      if (lastDay > sameTime.dateRange[1]) sameTime.dateRange[1] = lastDay;
    } else {
      courses.push(course);
    }
  }

  if (courses.length === 0) {
    throw new Error(`[GG] no synchronous meeting found in generalClassInfo() for url ${url}`);
  }

  return courses;
};

/**
 * @param {Object} course
 * @returns {boolean} false for a single date, e.g. an exam
 */
const isWeekly = ({ dateRange: [firstDay, lastDay] }) => firstDay < lastDay;

/**
 * Whether two rows of a class are one weekly time: the same days and hours, either in two rooms at once
 * or with a single date listed apart from the weeks in the same room.
 * A class that moves to another room gets a course object per room instead
 * @param {Object} course
 * @param {Object} other
 * @returns {boolean}
 */
const isSameTime = (course, other) =>
  course.timeRange === other.timeRange &&
  course.daysOfWeek.join() === other.daysOfWeek.join() &&
  (isWeekly(course) === isWeekly(other)
    ? course.dateRange[0] < other.dateRange[1] &&
      other.dateRange[0] < course.dateRange[1]
    : course.room === other.room);

/**
 * Drops the single dates (e.g. exams) of classes that also meet weekly; `scraperSecondPass` finds them as additional meetings.
 * A class without a weekly time keeps its last date
 * @param {Array<Object>} coursesInfo
 * @returns {Array<Object>}
 */
const recurringCourses = (coursesInfo) =>
  coursesInfo.filter(
    (course, i) =>
      isWeekly(course) ||
      !coursesInfo.some(
        (other, j) =>
          other.courseNum === course.courseNum && (isWeekly(other) || j > i)
      )
  );

/**
 * Reads one row of a class's meeting table
 * @param {Element} synchronousRow
 * @param {string} term
 * @param {string} courseNum
 * @param {string} institution
 * @returns {Object} courseObject
 */
const rowToCourse = (synchronousRow, term, courseNum, institution) => {
  // dateRange parsing
  let dateRangeString = synchronousRow.querySelector('[data-th="Meeting Dates"]').innerText;
  let dateRange = dateRangeString.split(" - ").map(function (dateString) {
    return parseDate(dateString, "mm/dd/yyyy");
  });

  // "Th", "Su" and "Sa" take two characters, so the days end at the first space, not at a fixed width
  let daysAndTimes = synchronousRow.querySelector('[data-th="Days and Times"]').innerText;
  let daysEnd = daysAndTimes.indexOf(" ");

  return {
    term: term.trim(), // {string}
    courseNum: courseNum.trim(), // {string}
    institution: institution.trim(), // {string}
    dateRange: dateRange, // {Array<Date>}
    daysOfWeek: daysOfWeekToArray(daysAndTimes.slice(0, daysEnd)), // {Array<boolean>}
    timeRange: daysAndTimes.slice(daysEnd).trim(), // {string} // format: hh:mm pm - hh:mm pm
    room: synchronousRow.querySelector('[data-th="Room"]').innerText.trim(), // {string}
    // "meetingType"   : // {string} populated in scraperSecondPass
    // "courseName"    : // {string} populated in scraperSecondPass
    // "excludedDates" : // {Array<Date>} populated in scraperSecondPass
    // "firstDate"     : // {Date} // populated in scraperSecondPass
    // "prettyName"   : // {string} // populated in scraperSecondPass
    // "sectionID"     : // {string} // populated in scraperSecondPass
    // "address"       : // COMING LATER // accessible only through outside site, likely will need to just make local lookup table
  }; // {CourseObject} spec
};

/**
 * Whether a scraped meeting is one of a course's weekly meetings
 * @param {Object} meeting
 * @param {Object} course
 * @returns {boolean}
 */
const isWeeklyMeeting = (meeting, course) => {
  const [firstDay, lastDay] = course.dateRange;
  return (
    meeting.courseNum === course.courseNum &&
    meeting.date >= firstDay &&
    meeting.date <= lastDay &&
    course.daysOfWeek[meeting.date.getUTCDay()] &&
    getTimes(meeting.timeRange, meeting.date).join() ===
      recurringGetTimes(course.timeRange, meeting.date).join()
  );
};

/**
 * The first date a course is listed for, whether or not it meets that day
 * @param {Object} course
 * @returns {Date}
 */
const firstListedDate = (course) => {
  const date = new Date(course.dateRange[0]);
  for (let i = 0; i < 6 && !course.daysOfWeek[date.getUTCDay()]; i++) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date;
};

/**
 * Enhances `coursesInfo` by cross-referencing between it and `weeks`.
 * Populates `meetingType`, `courseName` (but not `address` yet)
 * Also adds excluded meetings (e.g. breaks) and additional meetings (e.g. exams).
 * @param {Array<Array<Object>>} weeks // unmodified
 * @param {Array<Object>} coursesInfo // modifies coursesInfo in place.
 * @returns {Array<Object>} list of additional meetings
 */
const scraperSecondPass = (weeks, coursesInfo) => {
  // first, find the first meeting of the course.
  // log the date of this first meeting (needed for .ics spec stuff)
  // copy over `meetingType` and `courseName`
  const allMeetings = weeks.flatMap((week) => week.meetingObjects);
  for (const course of coursesInfo) {
    const firstWeeklyMeeting = allMeetings.find((meeting) =>
      isWeeklyMeeting(meeting, course)
    );
    course.firstDate = firstWeeklyMeeting?.date ?? firstListedDate(course);
    const { meetingType, courseName, sectionID, prettyName } =
      firstWeeklyMeeting ??
      allMeetings.find((meeting) => meeting.courseNum === course.courseNum);
    Object.assign(course, { meetingType, courseName, sectionID, prettyName });
  }

  /**
   * Excluded meetings are stored in their respective `coursesInfo` entry; additional meetings are returned
   * @param {Array<Object>} weeks
   * @returns {Array<Object>} list of additional meetings. the excluded meetings are stored directly inside of the `coursesInfo` object
   */
  const findExcludedAndAdditionalMeetings = (weeks) => {
    /**
     * Util: creates short string repr for a time range. Used as part of hash table key below
     * @param {string} timeRangeString
     * @param {string} format "week" for "hh:mm - hh:mm pm" format, "coursesInfo" for "hh:mm pm - hh:mm pm" format
     * @returns {string} "hhmm-hhmm" (start time, then end time)
     */
    const timeRangeRepr = (timeRangeString, format) => {
      let ARBITRARY_DATE = new Date();
      let timeRange;
      if (format == "week") {
        // "hh:mm - hh:mm pm" (first am/pm is ommitted)
        timeRange = getTimes(timeRangeString, ARBITRARY_DATE); // long string that is dumb. we will cut it down >:)
      } else if (format == "coursesInfo") {
        // "hh:mm pm - hh:mm pm"
        timeRange = recurringGetTimes(timeRangeString, ARBITRARY_DATE); // long string that is dumb
      } else {
        throw new Error(
          `timeRangeRepr() was passed unrecognized format ${format}`
        );
      }
      return timeRange.map((s) => s.slice(9, 13)).join("-"); // crop off extraneous info
    };

    for (const course of coursesInfo) {
      course.excludedDates = []; // initialize to no excluded dates
    }

    let additionalMeetings = [];

    // ###############################
    // Main loop through all the weeks
    // ###############################
    for (let week of weeks) {
      // First, a hash table of the meetings every course should have this week, between its own first and last day
      // hash is based on day, time range, course num
      let modelWeekHT = {};
      for (const course of coursesInfo) {
        const [firstDay, lastDay] = course.dateRange;
        const timeRange = timeRangeRepr(course.timeRange, "coursesInfo"); // single standardized string representing the timeRange
        for (let day = 0; day < 7; day++) {
          const date = new Date(week.sundayDate.getTime()); // make copy of the sunday
          date.setUTCDate(date.getUTCDate() + day); // then shift the date to the correct day of week
          if (course.daysOfWeek[day] && date >= firstDay && date <= lastDay) {
            modelWeekHT[[day, timeRange, course.courseNum].join("-")] = { course, date };
          }
        }
      }

      // Create a hash table for the actual week as well
      let thisWeekHT = {};
      for (let meeting of week.meetingObjects) {
        let day = meeting.date.getUTCDay();
        let timeRange = timeRangeRepr(meeting.timeRange, "week"); // single standarized string representing the timeRange
        let hash = [day, timeRange, meeting.courseNum].join("-");
        thisWeekHT[hash] = meeting;
      }
      let thisWeekKeys = Object.keys(thisWeekHT);

      // okay, setup's over
      // now the fun begins

      // finding excluded meetings
      // for meeting in model week, ensure that it appears in the actual week. if it doesn't, add it to the excluded meetings list
      for (let hash of Object.keys(modelWeekHT)) {
        if (thisWeekHT[hash] == null) {
          const { course, date: excludedDate } = modelWeekHT[hash];
          course.excludedDates.push(excludedDate);
        }
      }

      // finding additional meetings
      // for meeting in actual week, ensure it appears in the model week. If it doesn't, add it to the additional dates
      for (let hash of thisWeekKeys) {
        // for meeting in week
        if (modelWeekHT[hash] == null) {
          // if this meeting doesn't appear in the model week
          const additionalMeeting = thisWeekHT[hash];
          additionalMeetings.push(additionalMeeting);
        }
      }
    }

    return additionalMeetings;
  };

  let additionalMeetings = findExcludedAndAdditionalMeetings(weeks);
  return additionalMeetings;
};

// The part of the year every session of a term falls in, as [month, day] of its first and last day,
// by the last digit of the term code. (Spring is `3`, summer `5` and fall `9`.)
const TERM_SEASONS = {
  3: [[1, 10], [5, 20]],
  5: [[5, 10], [8, 31]],
  9: [[8, 25], [12, 24]],
};

/**
 * The dates between which a term's classes can meet. Sessions of one term can be weeks apart
 * (e.g. the May session and the second half of summer), so its classes do not always lead to each other
 * @param {string} term // format `1yys`, e.g. "1275" is summer (`5`) of 2027
 * @returns {Array<Date>} [firstDay, lastDay], or [] for a term code of another form
 */
const termDateRange = (term) => {
  const season = TERM_SEASONS[term.slice(3)];
  if (!/^\d{4}$/.test(term) || !season) return [];
  const year = 1900 + Number(term.slice(0, 3));
  return season.map(([month, day]) => new Date(Date.UTC(year, month - 1, day)));
};

// BEGIN ZONE OF EXTRA JANK

// Scraping up all meeting times, including catching when classes are canceled for holidays
// General game plan:
// 1. pick a sample week, then grab all the course numbers in it
// 2. Then get the general course info for each of those course numbers, store it somewhere
// 3. Then scrape every week of the term, and every week those courses span plus a week either side. A course
//    found there that is new (one that does not meet in the sample week, e.g. a half-semester course) goes back through 2 and 3
// 4. Finally compare every week with the courses to find when a class should appear but it doesn't

/**
 * Given a date, returns info on each course meeting in the semester containing that date. Also returns generally-true info about the courses in the semester
 * @param {string} [sampleDateString="today"] // format: "yyyy-mm-dd". Note: this should be a week of the semester with at least one class meeting, not breaktime
 * @returns {Object} {weeks {List<WeekObject>}, coursesInfo {List<CourseObject>}, additionalMeetings {List<MeetingObject>}}// has fields `.weeks` and `.coursesInfo`
 * `.weeks` is a doubly-nested array of every single class meeting in the semester
 * `.coursesInfo` is the general course info (e.g. term start and end days) for each class that meets during the semester
 */
const scrapeASemester = async (sampleDateString = "today") => {
  const sampleWeek = await weekToJSON(sampleDateString);
  if (sampleWeek.meetingObjects.length === 0) {
    throw new EmptyWeekError(`[GG] no classes in the week of ${sampleDateString}`);
  }
  const { term } = sampleWeek.meetingObjects[0];
  const termMeetingsOnly = (week) => ({
    ...week,
    meetingObjects: week.meetingObjects.filter(
      (meeting) => meeting.term === term
    ),
  });

  let coursesInfo = []; // general class info for all the courses you're enrolled in
  const weeksBySunday = new Map([
    [sampleWeek.sundayDate.getTime(), termMeetingsOnly(sampleWeek)],
  ]);
  // one meeting of each course that is in the scraped weeks but not yet in `coursesInfo`
  const meetingsOfUnreadCourses = () => {
    const meetingByCourseNum = new Map();
    for (const week of weeksBySunday.values()) {
      for (const meeting of week.meetingObjects) {
        if (!meetingByCourseNum.has(meeting.courseNum)) {
          meetingByCourseNum.set(meeting.courseNum, meeting);
        }
      }
    }
    for (const course of coursesInfo) {
      meetingByCourseNum.delete(course.courseNum);
    }
    return [...meetingByCourseNum.values()];
  };

  for (
    let meetings = meetingsOfUnreadCourses();
    meetings.length > 0;
    meetings = meetingsOfUnreadCourses()
  ) {
    coursesInfo.push(
      ...(await Promise.all(
        meetings.map((meeting) =>
          generalClassInfo(term, meeting.courseNum, meeting.institution)
        )
      )).flat()
    ); // concurrency, yo!

    // from a week before the earliest course starts to a week after the latest one ends, so we can be sure we got everything
    const startDate = new Date(
      Math.min(...coursesInfo.map((course) => course.dateRange[0]))
    );
    startDate.setUTCDate(startDate.getUTCDate() - 7);
    const endDate = new Date(
      Math.max(...coursesInfo.map((course) => course.dateRange[1]))
    );
    endDate.setUTCDate(endDate.getUTCDate() + 7);
    // and the whole term, for a course that is weeks away from every other one
    const [termStart = startDate, termEnd = endDate] = termDateRange(term);
    if (termStart < startDate) startDate.setTime(termStart.getTime());
    if (termEnd > endDate) endDate.setTime(termEnd.getTime());

    // `date` is the sunday of the week of interest. step size is one week
    const newWeeksPromises = [];
    for (
      let date = sundayThisWeek(startDate);
      date <= endDate;
      date.setUTCDate(date.getUTCDate() + 7)
    ) {
      if (!weeksBySunday.has(date.getTime())) {
        newWeeksPromises.push(weekToJSON(formatDate(date, "yyyy-mm-dd")));
      }
    }
    for (const week of await Promise.all(newWeeksPromises)) {
      weeksBySunday.set(week.sundayDate.getTime(), termMeetingsOnly(week));
    }
  }

  const weeks = [...weeksBySunday.values()].sort(
    (week, other) => week.sundayDate - other.sundayDate
  );

  coursesInfo = recurringCourses(coursesInfo);

  // soup up `coursesInfo` by pulling data out of `weeks`.
  let additionalMeetings = scraperSecondPass(weeks, coursesInfo);

  return {
    weeks: weeks,
    coursesInfo: coursesInfo,
    additionalMeetings: additionalMeetings,
  }; // {Array<MeetingObject>}
};
