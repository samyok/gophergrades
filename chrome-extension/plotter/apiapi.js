/**
 * abstraction built around the Schedule Builder API to help form requests and
 * form concise objects to represent data for use in the extension's UI
 */

/**
 * object to interface with the API and cache results
 */
class SBAPI {
  /**
   * private cache to store requested data so it can quickly be retrieved when
   * needed (e.g. user flips through built schedules)
   *
   * a class number names a different section at each institution and term
   *
   * @type {Map<string, SBSection>}
   */
  static #cache = new Map()

  /**
   * requests whose sections are not in the cache yet, by URL, so that map
   * updates in quick succession share one instead of each sending their own
   *
   * @type {Map<string, Promise<void>>}
   */
  static #pending = new Map()

  /**
   * @param sections{int[]} section numbers
   * @param semesterStrm{int} strm number for user's current semester
   * @param campus{string} code of the campus the schedule is for
   * @param institution{string} code of the institution that campus belongs to
   * @returns {SBSection[]} SBSchedule object with information from all sections
   */
  static async fetchSectionInformation(sections, semesterStrm, {campus, institution}) {
    const key = id => [institution, semesterStrm, id].join("/")
    const fetchSections = sections.filter(s => !SBAPI.#cache.has(key(s)))

    if (fetchSections.length !== 0) {
      let requestNbrs = fetchSections.join("%2C")
      //todo there's a proper way to form api requests using js objects
      const url = "https://schedulebuilder.umn.edu/api.php" +
          "?type=sections" +
          "&institution=" + institution +
          "&campus=" + campus +
          // todo use the right term/semester
          "&term=" + semesterStrm +
          "&class_nbrs=" + requestNbrs
      if (!SBAPI.#pending.has(url)) {
        SBAPI.#pending.set(url, fetch(url)
            .then((response) => response.json())
            .then((data) => {
              //add fetchSections to cache
              //a class number the API does not know comes back as an invalid row with no id
              data.filter(s => s.valid !== false).forEach(s => {
                const section_data = this.#constructSectionFromData(s)
                SBAPI.#cache.set(key(s.id), section_data)
              })
              //cached as undefined, so that it is not asked for on every redraw
              fetchSections.filter(s => !SBAPI.#cache.has(key(s)))
                  .forEach(s => SBAPI.#cache.set(key(s), undefined))
            })
            .finally(() => SBAPI.#pending.delete(url)))
      }
      await SBAPI.#pending.get(url)
    }

    return sections.map(s => SBAPI.#cache.get(key(s))).filter(Boolean)
  }

  /**
   * example from which the shape of api data is being elucidated:
   * https://schedulebuilder.umn.edu/api.php?type=sections&institution=UMNTC&campus=UMNTC&term=1233&class_nbrs=60085%2C60076%2C60200%2C57982%2C60367%2C59712%2C58026%2C58027%2C57985%2C57986%2C66368%2C66373%2C59261%2C59518
   *
   * @param data
   * @returns {SBSection}
   */
  static #constructSectionFromData(data) {
    const {
        id,
        campus,
        component, // lecture, discussion, laboratory, etc.
        credits,
        meetings,
    } = data;

    const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    // a row with no day (e.g. arranged or async) has no place in the week
    const held = meetings.filter(meeting => weekdays.some(day => meeting[day]))
    // beside a weekly row, a row with a single date is a one-off such as an
    // exam; a class with only such rows (e.g. seven Fridays) meets on those
    const recurring = held
        .filter(({start_date, end_date}) => start_date == null || start_date !== end_date)
    const weeklyMeetings = (recurring.length > 0 ? recurring : held)
        .map(meeting => new SBMeeting(
            // bools representing whether a class takes place on a given weekday
            weekdays.map(day => meeting[day]),
            meeting.start_time,
            meeting.end_time,
            meeting.room?.building))

    return new SBSection(id, weeklyMeetings)
  }
}

/**
 * one weekly meeting of a section; a section has one for each set of days that
 * share a time and place (e.g. a lecture on MWF plus one on Th)
 */
class SBMeeting {
  /**
   * @param days{boolean[]} whether it takes place on each weekday, from Monday
   * @param startTime{int} start time in seconds since midnight
   * @param endTime{int} end time in seconds since midnight
   * @param building{?string} name of the building it takes place in
   */
  constructor(days, startTime, endTime, building) {
    this.days = days
    this.startTime = startTime
    this.endTime = endTime
    this.building = building
  }
}

/**
 * object that encapsulates the important information returned by the schedule
 * builder API
 */
class SBSection {
  /**
   * @param id{int}
   * @param meetings{SBMeeting[]} empty for a section with no meeting time
   * (e.g. arranged or async)
   */
  constructor(id, meetings) {
    this.id = id
    this.meetings = meetings
  }

  /**
   * @param day{int} weekday index, from Monday
   * @returns {?SBMeeting} the section's meeting on that day, if it has one
   */
  meetingsOn(day) {
    const onDay = this.meetings.filter(meeting => meeting.days[day])
    // the API splits a meeting into one row per part of the term, e.g. around an exam
    return onDay.filter((meeting, i) =>
        onDay.findIndex(other => other.startTime === meeting.startTime
            && other.building === meeting.building) === i)
  }
}
