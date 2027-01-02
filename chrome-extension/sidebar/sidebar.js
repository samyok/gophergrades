const BASE_URL = "https://umn.lol";
// the notice for a section with no instructor is a page of the extension
const NO_INSTRUCTOR_URL = chrome.runtime.getURL("sidebar/noInstructor.html");
const isFrameOrigin = (origin) =>
  origin === BASE_URL || NO_INSTRUCTOR_URL.startsWith(`${origin}/`);

// listen for messages from the embedded grade frames; any other frame is ignored
window.addEventListener("message", (event) => {
  if (!isFrameOrigin(event.origin)) return;
  const { url, requestEmail, height } = event.data ?? {};
  // a clicked card asks for its class page, which opens in a new tab
  if (typeof url === "string" && url.startsWith(`${BASE_URL}/`)) {
    window.open(url, "_blank");
    return;
  }
  // the "no data" page asks who is reporting, so bug reports can be followed up on;
  // one whose frame was removed before its message arrived has no window to answer
  if (requestEmail) {
    event.source?.postMessage({ email: getInternetId() }, event.origin);
    return;
  }
  // an embedded page reports how tall its content is
  if (Number.isFinite(height) && height > 0) resizeFrame(event.source, height);
});

// an instructor frame shows every instructor of the class with that last name,
// stacked: the most today is six, about 1000px in a narrow frame. A page
// reporting more than twice that is not sized to it.
const MAX_FRAME_HEIGHT = 2000;

// make the grade frame showing the page in `source` as tall as that page;
// a window that is not one of the frames created here is ignored
const resizeFrame = (source, height) => {
  const frame = Array.from(
    document.querySelectorAll(".gopher-grades-container"),
    (container) => container.shadowRoot.querySelector("iframe")
  ).find((iframe) => iframe.contentWindow === source);
  if (!frame) return;
  frame.style.height = `${Math.min(height, MAX_FRAME_HEIGHT)}px`;
  // only a page of the site reports a height, so this is the one sign that the
  // frame's page arrived: it covers the loading logo, which stops animating
  frame.classList.add("loaded");
  setUnavailable(frame.getRootNode().host, false);
};

// a frame given up on, and the card of a built schedule it is in, take no room
// and cannot be seen or reached (see sidebar.css), which leaves the page as
// Schedule Builder draws it; a page that arrives after all shows again
const setUnavailable = (container, unavailable) => {
  [container, container.closest(".gopher-grades-portal")].forEach((part) => {
    if (part) part.inert = unavailable;
  });
};

// `load` also fires for the browser's own error page and for an error the
// server answers with. A page of the site reports its height about 20ms after
// its `load`, or after it comes on screen: how long one may take
const REPORT_GRACE_MS = 1000;

// a request that is never answered fires no `load`: how long a frame on screen
// may take to show its page
const ANSWER_TIMEOUT_MS = 10000;

// the frame containers whose `load` fired
const answered = new WeakSet();

// the wait running for the page of each frame container
const waits = new WeakMap();

// frames load lazily, and the browser does not draw a frame that is off screen,
// so its page cannot report a height from there: the wait for a frame's page
// starts when it is on screen, and the frame is given up on at its end
const framesOnScreen = new IntersectionObserver((entries) => {
  entries
    .filter((entry) => entry.isIntersecting)
    .forEach(({ target }) => {
      framesOnScreen.unobserve(target);
      waits.set(
        target,
        setTimeout(
          () => {
            const frame = target.shadowRoot.querySelector("iframe");
            if (!frame.classList.contains("loaded"))
              setUnavailable(target, true);
          },
          answered.has(target) ? REPORT_GRACE_MS : ANSWER_TIMEOUT_MS
        )
      );
    });
});

// starts the wait for the page of the frame in `container`, again if it had begun
const expectPage = (container) => {
  clearTimeout(waits.get(container));
  framesOnScreen.unobserve(container);
  framesOnScreen.observe(container);
};

// a debounce function to prevent the findCourses function from being called too many times
const debounce = (func, wait = 20, immediate = true) => {
  let timeout;
  return function () {
    let context = this,
      args = arguments;
    let later = function () {
      timeout = null;
      if (!immediate) func.apply(context, args);
    };
    let callNow = immediate && !timeout;
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
    if (callNow) func.apply(context, args);
  };
};

let internetId;

// get email so we can follow up on bug reports
const getInternetId = () => {
  if (internetId) return internetId;
  const matches = document
    .querySelector("[href='/logout.php']")
    ?.innerText.match(/\((.+)\)/);
  if (matches?.length > 1) internetId = matches[1];
  return internetId;
};

// the campus the page is showing and the institution it belongs to, as
// sidebar/campus.js reads them from Schedule Builder
const getCampus = () => {
  const { ggCampus, ggInstitution } = document.documentElement.dataset;
  return { campus: ggCampus, institution: ggInstitution };
};

// code to turn template string into an actual html element
const htmlToElement = (html) => {
  const template = document.createElement("template");
  html = html.trim(); // Never return a text node of whitespace as the result
  template.innerHTML = html;
  return template.content.firstChild;
};

const iframeTemplate = `
<div class="gopher-grades-container">
<link rel="stylesheet" href="${chrome.runtime.getURL("sidebar/sidebar.css")}">
<iframe class="gopher-grades-result-iframe" referrerpolicy="unsafe-url" loading="lazy"></iframe>
</div>
`;

const iframePortalTemplate = (iframeId, courseName) => `
<div class="gopher-grades-portal" id="${iframeId}">
<h3 class="portal-label">${courseName}</h3>
</div>
`;

// puts the card of a class on a built schedule, the one already there or a new
// one, after `previous`, the card of the class above it in the schedule
const placePortal = (iframeId, target, courseName, previous) => {
  const portal =
    document.querySelector(`#${iframeId}`) ??
    htmlToElement(iframePortalTemplate(iframeId, courseName));
  const first = target.querySelector(".gopher-grades-portal");
  // moving a card reloads its frame, which shows its loading logo again
  const move = (anchor, position) => {
    anchor[position](portal);
    const container = portal.querySelector(".gopher-grades-container");
    if (!container) return;
    container.shadowRoot.querySelector("iframe").classList.remove("loaded");
    answered.delete(container);
    expectPage(container);
  };
  // so one already in its place stays
  if (previous) {
    if (previous.nextElementSibling !== portal) move(previous, "after");
  } else if (!first) move(target, "append");
  else if (first !== portal) move(first, "before");
  return portal;
};

// the name a screen reader gives a grade frame: the class, as Schedule Builder
// writes it ("PSY 1001"), and the last name when the frame shows only the
// instructors who have it
const frameTitle = (course, lastName) =>
  lastName
    ? `Grades for ${course}, instructors named ${lastName}`
    : `Grades for ${course}`;

// code to add the iframe to the page
const prependFrame = (url, title, elem, direction = "prepend") => {
  if (elem.querySelector(".gopher-grades-container")) return;
  const frameContainer = htmlToElement(iframeTemplate);
  const frame = frameContainer.querySelector("iframe");
  frameContainer.attachShadow({ mode: "open" }).append(...frameContainer.childNodes);
  frame.src = url.replace(/ /g, "");
  frame.title = title;
  frame.onload = () => {
    answered.add(frameContainer);
    expectPage(frameContainer);
  };
  elem[direction](frameContainer);
  expectPage(frameContainer);
};

// if we need to go the other way, we can use this function (append instead of prepend)
const appendFrame = (url, title, elem) =>
  prependFrame(url, title, elem, "append");

// whether Schedule Builder is still waiting for data, as sidebar/campus.js
// reads it from Schedule Builder
const isLoading = () => document.documentElement.dataset.ggLoading === "true";

// the class a Schedule Builder heading names, "PSY 1001" of "PSY 1001:
// Introduction to Psychology". A page the browser translated to Chinese has a
// full-width colon there
const courseOfHeading = (heading) => heading.split(/[:：]/)[0].trim();

// Schedule Builder draws the course list again 50ms after the last class it
// was waiting for arrives (the debounced `updateCollection` of its
// CourseListView), which throws away any frame put in the list before. Course
// frames wait until Schedule Builder has all its answers and the page has then
// been still for longer than that.
const COURSES_SETTLE_MS = 100;

// if we're on the course list page (search), add a frame to each course in it
const loadCourses = debounce(
  (courseList) => {
    // the wait may end after the option was turned off; the end of loading
    // starts the wait again
    if (!displayGraphsInline || isLoading()) return;

    // list all ".panel" elements in the course list
    const coursePanels = courseList.querySelectorAll(".panel");
    Array.from(coursePanels).map((coursePanel) => {
      const parentPanel = coursePanel.parentElement;
      const courseId = parentPanel
        .querySelector("a[name]")
        ?.getAttribute("name");
      // the heading reads "PSY 1001: Introduction to Psychology"
      const course = courseOfHeading(
        parentPanel.querySelector(".panel-heading").innerText
      );
      prependFrame(
        `${BASE_URL}/class/${courseId}?static=all`,
        frameTitle(course),
        parentPanel.querySelector(".panel-body")
      );
    });
  },
  COURSES_SETTLE_MS,
  false
);

// Schedule Builder draws a class's sections as each answer with some arrives,
// then draws the whole list again 25ms after the last (the debounced render of
// its CourseSectionView), which throws away the first drawing and any frame put
// in it. Section frames wait until Schedule Builder has all its answers and the
// page has then been still for longer than that.
const SECTIONS_SETTLE_MS = 100;

// the class a course info page is about, as its heading reads: "CSCI 2021"
const getCourseId = (courseInfo) =>
  courseOfHeading(courseInfo.querySelector("h2").innerText);

// the cell of a section's meeting table that names its instructors. A table
// of reserved seats above it has two columns, so it is never found there
const instructorCell = (panel) =>
  panel.querySelector("table tbody tr td:nth-of-type(4)");

// the instructors of a section, as its row names them: one a line
const sectionInstructors = (panel) =>
  instructorCell(panel)
    .innerText.split("\n")
    .map((name) => name.trim())
    .filter(Boolean);

// add a frame to each section of the class on the course info page, showing
// the instructors with the last name of one teaching it
const loadSectionFrames = debounce(
  () => {
    const courseInfo = document.querySelector("#crse-info");
    // the wait may end after the option was turned off or the page was left;
    // the end of loading starts the wait again
    if (!courseInfo || !shouldDisplayGraphs() || isLoading()) return;
    const courseId = getCourseId(courseInfo);

    Array.from(document.querySelectorAll(".panel-body")).forEach((panel) => {
      const cell = instructorCell(panel);
      if (!cell) return;
      // under the meeting table, also when reserved seats are listed first
      const section = cell.closest(".table-responsive");
      // a section with no instructor has a muted "None listed." in place of a
      // name: umn.lol has no page for it, so the notice comes with the extension
      if (cell.querySelector(".text-muted")) {
        appendFrame(
          `${NO_INSTRUCTOR_URL}?course=${encodeURIComponent(courseId)}`,
          `Grades for ${courseId}: no instructor listed`,
          section
        );
        return;
      }
      // a co-taught section lists one instructor a line; the page shows the
      // first of them it has grades for
      const profs = cell.innerText
        .split("\n")
        .map((name) => name.trim().split(" ").reverse()[0])
        .filter(Boolean);
      if (!profs.length) return;

      // `instructors` names each in full, so two of the class who share a
      // last name can be told apart. `static` is the name a site from before
      // `instructors` shows; it sends a request with a key it does not read on
      // to the one without
      const instructors = `&instructors=${sectionInstructors(panel)
        .map(encodeURIComponent)
        .join(",")}`;
      appendFrame(
        `${BASE_URL}/class/${courseId}?static=${profs.at(-1)}${instructors}`,
        frameTitle(courseId, profs.join(" or ")),
        section
      );
    });
  },
  SECTIONS_SETTLE_MS,
  false
);

// if we're on the course info page, load the course with all the professors and sections
const loadCourseInfo = (courseInfo) => {
  const courseId = getCourseId(courseInfo);
  appendFrame(
    `${BASE_URL}/class/${courseId}?static=all`,
    frameTitle(courseId),
    courseInfo
  );
  loadSectionFrames();
};

// if we're on a built schedule, show one card per class in it, in its order
const loadCourseSchedule = () => {
  const courses = Array.from(
    document.querySelectorAll("#schedule-courses tr:has(h4)")
  ).map((tr) => {
    // the row also holds the course's preference menu, the heading only its name
    const courseName = tr.querySelector("h4").innerText.trim();
    const course = courseOfHeading(courseName);
    return {
      course,
      courseId: course.replaceAll(" ", ""),
      courseName,
    };
  });
  // no class rows yet: the schedule is still loading, its cards stay as they are
  if (courses.length === 0) return;
  const iframeTarget = document.querySelector("#app-main .col-xs-12");

  // Next and Previous swap the schedule in place, so the cards of the last
  // one are still here: drop those of classes this one does not have
  const courseIds = courses.map(({ courseId }) => courseId);
  iframeTarget.querySelectorAll(".gopher-grades-portal").forEach((portal) => {
    if (!courseIds.includes(portal.id)) portal.remove();
  });

  let previous;
  courses.forEach(({ course, courseId, courseName }) => {
    const portal = placePortal(courseId, iframeTarget, courseName, previous);
    appendFrame(
      `${BASE_URL}/class/${courseId}?static=all`,
      frameTitle(course),
      portal
    );
    previous = portal;
  });
};

// whether the option to load the graphs inline is on; undefined until it is known
let displayGraphsInline;

// umn.lol only has Twin Cities classes; other campuses use the same codes
// for different classes (Duluth's SOC 1101 is not Twin Cities')
const shouldDisplayGraphs = () =>
  displayGraphsInline && getCampus().campus === "UMNTC";

const onAppChange = () => {
  if (!shouldDisplayGraphs()) return;

  const courseList = document.querySelector(".course-list-results");
  const courseInfo = document.querySelector("#crse-info");
  const courseSchedule = document.querySelector("#schedule-courses");

  // determine which page we're on and load the appropriate data.
  if (courseList) loadCourses(courseList);
  else if (courseInfo) loadCourseInfo(courseInfo);
  else if (courseSchedule) loadCourseSchedule();
};

const applySettings = (settings) => {
  displayGraphsInline = withDefaultSettings(settings)["sb:displayGraphsInline"];
  if (!displayGraphsInline) {
    document
      .querySelectorAll(".gopher-grades-container, .gopher-grades-portal")
      .forEach((graph) => graph.remove());
  }
  onAppChange();
};

// a change that arrives before this read answers is newer than its result
chrome.storage.sync.get("settings").then((result) => {
  if (displayGraphsInline === undefined) applySettings(result.settings);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes.settings) {
    applySettings(changes.settings.newValue);
  }
});

let loaded = false;
const onLoad = () => {
  if (loaded) return;
  loaded = true;

  const app = document.querySelector("#app-container");

  const appObserver = new MutationObserver(onAppChange);

  appObserver.observe(app, { childList: true, subtree: true });
  appObserver.observe(document.documentElement, {
    attributeFilter: ["data-gg-loading"],
  });
};

window.addEventListener("load", onLoad);
// also call the onLoad function immediately; this fixes an issue in Firefox where the page loads before the script is loaded and thus the script doesn't run.
onLoad();
