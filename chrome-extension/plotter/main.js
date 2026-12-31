// whether the option to show the map is on; undefined until it is known
let showMapOfClasses

let schedulePresented = false
let plotterPresented = false

// the days that have a button above the map, in the buttons' order
const BUTTON_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

let daySelected = "Monday"

// counts map updates, so one that waited on the network can tell it is stale
let latestMapUpdate = 0

// how long (ms) after a failed load any page change may try it again
const RETRY_DELAY = 5000

// when (ms) that is; never, unless the last load failed
let retryMapAt = Infinity

// the Map button sits in both of the page's button bars: one for wide windows,
// one for narrow ones. Each entry is the button's id and the bar it goes in
const MAP_BUTTON_BARS = [
  ["gg-map-btn", "div#rightside div.btn-group"],
  ["gg-map-btn-narrow", "#button-bar > div.btn-group.btn-group-justified.hidden-print.visible-sm.visible-xs"],
]
const MAP_BUTTON_GROUPS = MAP_BUTTON_BARS.map(([id]) => `#${id}`).join(", ")
const MAP_BUTTONS = MAP_BUTTON_BARS.map(([id]) => `#${id}-btn`).join(", ")

// the map is a picture of the Twin Cities campus; the other campuses have none
const campusHasMap = () => getCampus().campus === "UMNTC"

/**
 * updates the UI to match the current state of the page
 *
 * this is where all the decisions on when to refresh different components are
 * made:
 *    UI creation
 *    UI updates
 *
 * @param mutations{MutationRecord[]} mutations from MutationObserver
 */
async function onChange(mutations) {
  if (!showMapOfClasses) return;

  // the page can change campus without reloading
  if (!campusHasMap()) return removeUI();

  //update iff schedule view is present
  if (!presentUI()) return;

  // the plotter's own writes (distance text, maps link, day buttons) are not
  // page changes; reacting to them would redraw the map forever
  const plotter = document.querySelector("#gg-plotter")
  mutations = mutations.filter(m => !plotter?.contains(m.target))
  if (mutations.length === 0) return;

  // update button only when necessary
  // (changes to DOM structure, e.g. button is removed, or a change to a
  // campus that has a map)
  let doUpdateButton = mutations.find(m => m.type === "childList" || m.target === document.documentElement)

  if (doUpdateButton) updateButton();
  if (plotterPresented && (Date.now() >= retryMapAt || mutations.some(changesMap))) await updateMap();
}

/**
 * tells whether a page change can alter what the map draws: the section list
 * (whose cells also carry the class colors and the hover highlight), the term
 * and campus on the root element, or the canvas itself
 *
 * @param mutation{MutationRecord}
 * @returns {boolean}
 */
function changesMap({type, target}) {
  if (type === "attributes") {
    // a map left empty by a failed load has nothing to color or highlight
    return target.matches(retryMapAt === Infinity ? "html, #schedule-courses td" : "html")
  }

  return Array.from(document.querySelectorAll("#schedule-courses, #gg-plotter-map"))
      .some(node => node.contains(target) || target.contains(node))
}

/**
 * creates the plotter UI if a schedule has appeared since the last look
 *
 * @returns {Element | null} the schedule view, if the page is showing one
 */
function presentUI() {
  const schedule = document.querySelector("#schedule-main");

  //create elements if change is detected
  if (schedule !== schedulePresented) {
    schedulePresented = schedule
    if (schedule) {
      createUI()
    }
  }

  return schedule
}

/**
 * takes the map and its buttons off the page, so that turning the option back
 * on starts from a closed map
 */
function removeUI() {
  document.querySelectorAll(`#gg-plotter, ${MAP_BUTTON_GROUPS}`).forEach(node => node.remove())
  schedulePresented = false
  plotterPresented = false
  // a map update still waiting on the network has nothing left to draw on
  latestMapUpdate++
}

/**
 * shows or removes the map as the option is read and whenever it changes,
 * without waiting for the page to change or be reloaded
 */
function applyMapSetting(settings) {
  const wasShown = showMapOfClasses
  showMapOfClasses = withDefaultSettings(settings)["sb:showMapOfClasses"]
  if (showMapOfClasses) {
    if (campusHasMap() && presentUI()) updateButton()
  } else if (wasShown) removeUI()
}

function updateButton() {
  const buttonTemplate = (id, active) => `
  <div id="${id}" class="btn-group">
    <button id="${id}-btn" type="button" class="btn btn-default ${active ? "active" : ""}" aria-pressed="${active}">
      <i class="fa fa-map"></i> Map
    </button>
  </div>
  `;

  for (const [id, barSelector] of MAP_BUTTON_BARS) {
    const group = document.querySelector(barSelector)
    //button bar not loaded yet or button already exists
    if (!group || document.querySelector(`#${id}`)) continue;
    group.insertBefore(htmlToElement(buttonTemplate(id, plotterPresented)), group.children[2])
  }
  document.querySelectorAll(MAP_BUTTONS).forEach(node => {
    node.onclick = toggleMap
  });
}

function toggleMap() {
  plotterPresented = !plotterPresented
  const plotter = document.querySelector("#gg-plotter")
  plotter.style.display = plotterPresented ? "block" : "none"
  // the page shows one of its two button bars, depending on the window width
  document.querySelectorAll(MAP_BUTTONS).forEach(button => {
    button.classList.toggle("active", plotterPresented)
    button.setAttribute("aria-pressed", plotterPresented)
  })
  if (plotterPresented) updateMap()

  //todo: consider map an option like the schedule and agenda?
  // as in: replace the agenda/schedule when the map button is pressed
  // i don't really like it
  // you can hover over scheduler items and see where they are on the map
  // it's a feature
}

/**
 * creates the plotter UI
 *
 * reasons to call this function:
 *  - loading a schedule view for the first time
 *  - changing from agenda view to calendar view
 *    - (buttons obliterate entire main content view and replace it)
 */
function createUI() {
  const right = document.querySelector("#rightside");

  //prepare map to be drawn on
  //todo: needs to detect sat and sun, but always add mon-fri by default
  // or maybe it doesn't need to add all 5 by default? wouldn't be useful
  const plotterTemplate = `
<div id="gg-plotter">
    <div class="btn-group btn-group-justified hidden-print" style="margin-bottom: 1em;">
    ${BUTTON_DAYS.map(day => {
    return `
        <div class="btn-group">
            <button id="gg-plotter-${day.toLowerCase()}-btn" type="button" class="btn btn-default" aria-pressed="false">
                ${ day.slice(0, 3) }
            </button>
        </div>
      `
  }).join("")}
    </div>
    <div style="display: flex; justify-content: space-between">
        <div id="gg-plotter-info">
            <div id="gg-plotter-distance">unknown</div>
            <div id="gg-plotter-report" style="color: #f00"></div>
        </div>
        <div>
            <a id="gg-plotter-gmaps" class="btn btn-primary" target="_blank">
                <i class="fa fa-map-pin"></i> View in Google Maps
            </a>
        </div>
    </div>
    <canvas id="gg-plotter-map" role="img" aria-label="Map of ${daySelected}" width="2304" height="1296" class="card" style="padding-top: 5px; padding-bottom: 5px;"></canvas>
</div>
  `

  const plotter = htmlToElement(plotterTemplate)
  if (!plotterPresented) {
    plotter.style.display = "none"
  }
  //insert as second child (before the second object; the schedule)
  right.insertBefore(plotter, right.children[1])
  //todo: if rightside's class is col-md-12, fullscreen is active
  // place plotter to the right of the schedule?

  //add button functionality
  BUTTON_DAYS.forEach(day => {
    const button = document.querySelector(`#gg-plotter-${day.toLowerCase()}-btn`)
    button.onclick = async function () {
      setDayButtonSelected(day)
      daySelected = day
      await updateMap()
    }
  })
  //the UI is rebuilt on every view switch; keep the day the map still draws
  setDayButtonSelected(daySelected)
}

/**
 * takes the day and makes the corresponding button have the active styling
 * and pressed state while inactivating all others
 *
 * @param activeDay string of day to switch to active styling
 */
function setDayButtonSelected(activeDay) {
  //reset button styling
  BUTTON_DAYS.forEach(day => {
    const button = document.querySelector(`#gg-plotter-${day.toLowerCase()}-btn`)
    const active = day === activeDay
    button.className = active ? "btn btn-default active" : "btn btn-default";
    button.setAttribute("aria-pressed", active)
  })

}

/**
 * says in words what the map draws for a day: its stops in the order they are
 * attended, for readers who cannot see the canvas
 *
 * @param day{string} name of the day
 * @param sections{PlotterSection[]} the day's stops, in order
 * @returns {string}
 */
function describeMap(day, sections) {
  const stops = sections.map(section => section.location.location)
  // not "no classes": a failed request or unmapped buildings also leave no stops
  if (stops.length === 0) return `Map of ${day}: no stops`
  if (stops.length === 1) return `Map of ${day}: ${stops[0]}`
  return `Map of ${day}, ${stops.length} stops in order: ${stops.join(", ")}`
}

/**
 * @param plotterSections{PlotterSection[]} sections scraped from the page
 * @param day{string} name of the day
 * @returns {PlotterSection[]} the sections in the day's column of the page's
 * week grid, which names each class by its label
 */
function getPageDaySections(plotterSections, day) {
  const column = document.querySelector(
      `td.itin-day[data-day="${BUTTON_DAYS.indexOf(day)}"]`)
  if (!column) return []
  const labels = Array.from(column.querySelectorAll(".itinblock-bg"), block => block.title)
  return plotterSections.filter(section => labels.includes(section.label))
}

/**
 * plots on the map the representation of all the classes in a schedule from
 * information on the page (namely the section list in the left column)
 */
async function updateMap() {
  const canvas = document.querySelector("#gg-plotter-map");
  // canvas not loaded yet
  if (!canvas) return

  let schedule = getScheduleSections()
  const section_nbrs = schedule.sections.map(s => s.id)
  const term = Number(getTermStrm())

  //fetch data from api
  //this await is necessary despite saying it's not idk it's async bro
  const update = ++latestMapUpdate
  // while this one loads, the row highlight counts again
  retryMapAt = Infinity
  let retryAt = Infinity
  // if the request fails the map is drawn empty rather than left on the previous schedule
  const [section_data, pictures] = await Promise.all([
    SBAPI.fetchSectionInformation(section_nbrs, term, getCampus())
        .catch(error => {
          log("could not load sections: " + error)
          retryAt = Date.now() + RETRY_DELAY
          return []
        }),
    loadMapPictures(),
  ])
  // a newer update started while this one waited; the map is that one's to draw
  if (update !== latestMapUpdate) return
  // the page left the schedule view while this one waited; nothing is left to draw on
  if (!canvas.isConnected) return
  retryMapAt = retryAt

  const stops = getDayStops(schedule.sections, section_data, daySelected)
  //a building that is not on the map cannot be drawn
  const sections = stops.filter(stop => stop.location)

  //report the sections that meet on this day but do not have a location
  //if the request failed, the page's week grid still tells which ones meet
  const missing = retryAt === Infinity
      ? new Set(stops.filter(stop => !stop.location).map(stop => stop.id)).size
      : getPageDaySections(schedule.sections, daySelected).filter(sec => !sec.location).length
  document.querySelector("#gg-plotter-report").textContent = missing === 0 ? "" :
      `Warning: ${missing} ${missing === 1 ? "section does" : "sections do"} not have a location`

  //maybe this object stuff is kinda gross, where should this parsing go
  schedule.sections = sections

  // monitor changes and update map
  const ctx = canvas.getContext("2d")
  const mapper = new Mapper(ctx)
  mapper.drawMap(schedule, pictures)
  canvas.setAttribute("aria-label", describeMap(daySelected, sections))

  const miles = calculateDistances(sections)
  const dist = miles.toLocaleString(undefined, {maximumFractionDigits: 2})
  // a day with fewer than two stops, or with every stop in one building,
  // has nothing to walk between
  document.querySelector("#gg-plotter-distance").textContent = miles === 0 ? "" :
      `Distance: >${dist} miles`

  const latLongs = pixelsToLatLong(sections);
  const link = "https://www.google.com/maps/dir/" +
      latLongs.map(c => c[0]+","+c[1]).join("/")
  const gMapsNode = document.querySelector("#gg-plotter-gmaps")
  // i really wish i knew what i was doing
  if (gMapsNode.href !== link) {
    gMapsNode.href = link
  }
  // a day with no stops has no route to open; hidden rather than removed,
  // the button keeps its place and the map stays where it is
  gMapsNode.style.visibility = sections.length === 0 ? "hidden" : ""
}

/**
 * picks out the meetings held on a day, in the order they are attended
 *
 * @param plotterSections{PlotterSection[]} sections scraped from the page
 * @param sectionData{SBSection[]} the same sections' meetings from the API
 * @param day{string} name of the day
 * @returns {PlotterSection[]} a stop for each of the day's meetings, where it
 * is held; without a location if its building is not on the map
 */
function getDayStops(plotterSections, sectionData, day) {
  //the API's week starts on Monday, unlike the day buttons
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayIndex = days.indexOf(day)

  return sectionData
      .flatMap(section => section.meetingsOn(dayIndex).map(meeting => ({id: section.id, meeting})))
      //sort by start time to plot schedule in order
      .sort((a, b) => a.meeting.startTime - b.meeting.startTime)
      .map(({id, meeting}) => {
        const {color} = plotterSections.find(ps => ps.id === id)
        //the page lists one building per section; each meeting has its own
        const location = locations.find(loc => loc.location === meeting.building)
        return new PlotterSection(id, location, color)
      })
}

/**
 * scrapes locally available information about the current schedule's sections
 * (section number, location, color)
 *
 * @returns {PlotterSchedule} array of section objects with section, location,
 * and color attributes
 */
function getScheduleSections() {
  let currColor = null
  let currCourse = null
  const scheduleBody = document.querySelector(
      "#schedule-courses > div > div > table > tbody");
  const scheduleList = Array.from(scheduleBody.children)

  let sections = []
  let selected = null

  scheduleList.forEach(element => {
    const tds = element.children

    //class header
    if (tds.length === 3) {
      currColor = tds[0].style.backgroundColor
      //"CSCI 2021: Machine Architecture and Organization"
      currCourse = tds[1].textContent.split(":")[0].trim()
      return
    }

    //section (id/location)
    const sectionCell = tds[1]
    //check this td for highlighting (could check any other than the first)
    const highlighted = sectionCell.classList.contains("info")
    const sectionNbr = Number(sectionCell.firstElementChild.textContent.trim())
    //this should only evaluate to true once, but shouldn't cause problems
    // if this statement doesn't hold
    if (highlighted) selected = sectionNbr;

    //location (excl. room no. (for now))
    //a section can have multiple locations for different meeting times
    let location = tds[4].firstElementChild.textContent.trim();
    if (location === "No room listed.") {
      location = undefined
    } else if (location === "Remote Class" || location === "Online Only") {
      //todo: acknowledge
      // when it says remote class that means mandatory attendance which would
      // be important to tell the user about whatever none of this matters
      location = undefined
    } else {
      const locationObject = locations.find(loc => loc.location === location);
      if (!locationObject) {
        location = undefined
      } else {
        location = locationObject
      }
    }

    //as the week grid names it: "CSCI 2021 001 LEC"
    const label = `${currCourse} ${tds[2].textContent.trim()}`
    const newSection = new PlotterSection(sectionNbr, location, currColor, label);
    sections.push(newSection)
  });

  return new PlotterSchedule(sections, selected)
}

// the pictures drawn on the map: the campus and the logo
const MAP_PICTURES = ["plotter/walking.webp", "static/icons/icon-128.png"]

// each picture's load, once the map has been opened
const mapPictureLoads = {}

/**
 * loads the pictures the first time the map is drawn rather than on every
 * page: the campus is 0.46 MB. they are kept off the page, where adding or
 * removing one would count as a page change and redraw the map
 *
 * @returns {Promise<(HTMLImageElement | undefined)[]>} the pictures, in the
 * order above; one that could not load is missing, and is tried again by the
 * next call
 */
function loadMapPictures() {
  return Promise.all(MAP_PICTURES.map(path => {
    mapPictureLoads[path] ??= (() => {
      const picture = new Image()
      picture.src = chrome.runtime.getURL(path)
      return picture.decode().then(() => picture, error => {
        log("could not load " + path + ": " + error)
        delete mapPictureLoads[path]
      })
    })()
    return mapPictureLoads[path]
  }))
}

// initialization; keep out of global scope
{
  new MutationObserver(onChange).observe(document, {
    childList: true,
    attributes: true,
    subtree: true
  });

  // a change that arrives before this read answers is newer than its result
  chrome.storage.sync.get("settings").then((result) => {
    if (showMapOfClasses === undefined) applyMapSetting(result.settings)
  })

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "sync" && changes.settings) {
      applyMapSetting(changes.settings.newValue)
    }
  })
}
