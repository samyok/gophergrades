// whether the option to show the map is on; undefined until it is known
let showMapOfClasses

let schedulePresented = false
let plotterPresented = false

let daySelected = "Monday"

// counts map updates, so one that waited on the network can tell it is stale
let latestMapUpdate = 0

// how long (ms) after a failed load any page change may try it again
const RETRY_DELAY = 5000

// when (ms) that is; never, unless the last load failed
let retryMapAt = Infinity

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

  mutations.forEach(mutation => {
    switch (mutation.type) {
      case "childList":
        break;
      case "attributes":
        switch (mutation.attributeName) {
          case "status":
          case "username":
          default:
            break;
        }
        break;
    }
  })
}

/**
 * tells whether a page change can alter what the map draws: the section list
 * (whose cells also carry the class colors and the hover highlight), the term
 * in the breadcrumbs, the campus on the root element, or the canvas itself
 *
 * @param mutation{MutationRecord}
 * @returns {boolean}
 */
function changesMap({type, target}) {
  if (type === "attributes") {
    // a map left empty by a failed load has nothing to color or highlight
    return target.matches(retryMapAt === Infinity ? "html, #schedule-courses td" : "html")
  }

  return Array.from(document.querySelectorAll("#schedule-courses, .app-crumbs, #gg-plotter-map"))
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
  document.querySelectorAll("#gg-plotter, #gg-map-btn").forEach(node => node.remove())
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
  const group = document.querySelector("div#rightside div.btn-group")
  const buttonPresent = document.querySelector("#gg-map-btn")
  //button bar not loaded yet or button already exists
  if (!group || buttonPresent) return;

  const buttonTemplate = (active) => `
  <div id="gg-map-btn" class="btn-group">
    <button id="gg-map-btn-btn" type="button" class="btn btn-default ${active ? "active" : ""}" aria-pressed="${active}">
      <i class="fa fa-map"></i> Map
    </button>
  </div>
  `;

  const newButton = htmlToElement(buttonTemplate(plotterPresented))
  group.insertBefore(newButton, group.children[2])
  const group2 = document.querySelector("#button-bar > div.btn-group.btn-group-justified.hidden-print.visible-sm.visible-xs")
  group2.insertBefore(newButton.cloneNode(true), group2.children[2])
  document.querySelectorAll("#gg-map-btn-btn").forEach(node => {
    node.onclick = toggleMap
  });
}

function toggleMap() {
  plotterPresented = !plotterPresented
  const plotter = document.querySelector("#gg-plotter")
  // const map = document.querySelector("#gg-plotter-map")
  plotter.style.display = plotterPresented ? "block" : "none"
  // the page shows one of its two button bars, depending on the window width
  document.querySelectorAll("#gg-map-btn-btn").forEach(button => {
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
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const right = document.querySelector("#rightside");

  //we must know from updateUI this is already false
  // if (!right) return

  //prepare map to be drawn on
  //todo: needs to detect sat and sun, but always add mon-fri by default
  // or maybe it doesn't need to add all 5 by default? wouldn't be useful
  const plotterTemplate = `
<div id="gg-plotter">
    <div class="btn-group btn-group-justified hidden-print" style="margin-bottom: 1em;">
    ${days.map(day => {
    //NOW WE'rE CODING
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
  days.forEach(day => {
    const button = document.querySelector(`#gg-plotter-${day.toLowerCase()}-btn`)
    button.onclick = async function () {
      setDayButtonSelected(day)
      daySelected = day
      await updateMap()
    }
  })
  //the UI is rebuilt on every view switch; keep the day the map still draws
  setDayButtonSelected(daySelected)
  // const mapDiv = document.createElement("div")
  // mapDiv.id = "gg-plotter-slippy"
  // mapDiv.style.aspectRatio = "auto 2304/1296";
  // right.appendChild(mapDiv)

  // const map = L.map('gg-plotter-slippy').setView([44.9742, -93.2326], 13);

  // // we should not be using openstreetmap in production as it is a free service
  // // that is funded by donations
  // L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  //     attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  // }).addTo(map);

  // L.marker([44.9742, -93.2326]).addTo(map)
  //     .bindPopup('meme<br>memes')
  //     .openPopup();
}

/**
 * takes the day and makes the corresponding button have the active styling
 * and pressed state while inactivating all others
 *
 * @param activeDay string of day to switch to active styling
 */
function setDayButtonSelected(activeDay) {
  //maybe make global at this point
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  //reset button styling
  days.forEach(day => {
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
 * plots on the map the representation of all the classes in a schedule from
 * information on the page (namely the section list in the left column)
 */
async function updateMap() {
  const canvas = document.querySelector("#gg-plotter-map");
  // canvas not loaded yet
  if (!canvas) return

  let schedule = getScheduleSections()
  const invalidSections = schedule.sections.filter(sec => sec.location === undefined)
  const section_nbrs = schedule.sections.map(s => s.id)
  const term = Number(getTermStrm())

  //report if there are any sections that do not have a location
  // (known from the page alone, so it does not wait for the api)
  const reportNode = document.querySelector("#gg-plotter-report")
  const missing = invalidSections.length
  reportNode.textContent = missing === 0 ? "" :
      `Warning: ${missing} ${missing === 1 ? "section does" : "sections do"} not have a location`

  //fetch data from api
  //this await is necessary despite saying it's not idk it's async bro
  const update = ++latestMapUpdate
  // while this one loads, the row highlight counts again
  retryMapAt = Infinity
  let retryAt = Infinity
  // if the request fails the map is drawn empty rather than left on the previous schedule
  const [section_data] = await Promise.all([
    SBAPI.fetchSectionInformation(section_nbrs, term, getCampus())
        .catch(error => {
          log("could not load sections: " + error)
          retryAt = Date.now() + RETRY_DELAY
          return []
        }),
    loadMapImages(),
  ])
  // a newer update started while this one waited; the map is that one's to draw
  if (update !== latestMapUpdate) return
  // the page left the schedule view while this one waited; nothing is left to draw on
  if (!canvas.isConnected) return
  retryMapAt = retryAt

  const sections = getDaySections(schedule.sections, section_data, daySelected)
  //maybe this object stuff is kinda gross, where should this parsing go
  schedule.sections = sections

  // monitor changes and update map
  const ctx = canvas.getContext("2d")
  const mapper = new Mapper(ctx)
  mapper.drawMap(schedule)
  canvas.setAttribute("aria-label", describeMap(daySelected, sections))

  const miles = calculateDistances(sections)
  const dist = miles.toLocaleString(undefined, {maximumFractionDigits: 2})
  // determines whether or not the difference between subsequent sections is greater than 1 mile
  let interCampusTravel = false
  let prev = null
  for (let i = 0; i < sections.length; i++) {
    const curr = sections[i].location.x
    if (prev && (curr > 1500) !== (prev > 1500)) {
      interCampusTravel = true
      break
    }
    prev = curr
  }
  // a day with fewer than two stops, or with every stop in one building,
  // has nothing to walk between
  document.querySelector("#gg-plotter-distance").textContent = miles === 0 ? "" :
      `Distance: >${(interCampusTravel ? ">>>>" : "")+dist} miles`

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
 * @returns {PlotterSection[]} a stop for each of the day's meetings, where it is held
 */
function getDaySections(plotterSections, sectionData, day) {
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
      //a building that is not on the map cannot be drawn
      .filter(section => section.location)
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
      return
    }

    //section (id/location)
    let sectionNbr = tds[1]
    //check this td for highlighting (could check any other than the first)
    const highlighted = sectionNbr.classList.contains("info")
    if (sectionNbr) {
      sectionNbr = sectionNbr.firstElementChild.textContent.trim();
      try {
        sectionNbr = Number(sectionNbr)
      } catch {
        sectionNbr = null
      }
    } else {
      sectionNbr = null;
    }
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

    const newSection = new PlotterSection(sectionNbr, location, currColor);
    sections.push(newSection)
  });

  return new PlotterSchedule(sections, selected)
}

// the pictures drawn on the map, by the id of their img tag
const MAP_IMAGES = {
  "gg-map-image": "plotter/walking.webp",
  "gg-logo-image": "static/icons/icon-128.png",
}

// each picture's load, once the map has been opened
const mapImageLoads = {}

/**
 * loads the map picture and the logo as hidden img tags, the first time the
 * map is drawn rather than on every page: the picture is 0.46 MB
 * (img tags seem to be the most valid way for some reason)
 *
 * @returns {Promise} settles when each is ready to draw, or could not load
 */
function loadMapImages() {
  return Promise.all(Object.entries(MAP_IMAGES).map(([id, path]) => {
    mapImageLoads[id] ??= (() => {
      const image = htmlToElement(
          `<img src="${chrome.runtime.getURL(path)}" id="${id}" style="display: none;">`)
      document.body.appendChild(image)
      // a picture that cannot load is taken back off the page: the map is
      // drawn without it, and the next draw tries it again
      return image.decode().catch(error => {
        log("could not load " + path + ": " + error)
        image.remove()
        delete mapImageLoads[id]
      })
    })()
    return mapImageLoads[id]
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
