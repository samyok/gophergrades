const REPORT_URL = "https://umn.lol/api/report";
// the pages that embed this notice (see the manifest)
const SCHEDULE_BUILDER = /^https:\/\/([\w-]+\.)*schedulebuilder\.umn\.edu$/;
const HINT =
  "Please click the report button if this is a mistake, and we'll be pinged on Discord.";
const FAILED = "We couldn't send your report. Please try again.";

const notice = document.querySelector("#notice");
const hint = document.querySelector("#hint");
const button = document.querySelector("#report");
const course = new URLSearchParams(window.location.search).get("course");
let email = "";

// the frame is made as tall as the notice
new ResizeObserver(([entry]) => {
  const height = Math.ceil(entry.borderBoxSize[0].blockSize);
  window.parent.postMessage({ height }, "*");
}).observe(notice);

// only the Schedule Builder page knows who is reporting
window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  if (!SCHEDULE_BUILDER.test(event.origin)) return;
  if (typeof event.data?.email === "string") email = event.data.email;
});
window.parent.postMessage({ requestEmail: true }, "*");

const sendReport = async () => {
  try {
    const res = await fetch(REPORT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        // the page that showed this notice before the extension drew it
        url: `/class/${course.replace(/ /g, "")}?static=listed.`,
        email,
        source: "extension",
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
};

button.addEventListener("click", async () => {
  button.disabled = true;
  const sent = await sendReport();
  button.dataset.status = sent ? "sent" : "failed";
  button.textContent = sent ? "Reported" : "Try again";
  button.disabled = sent;
  hint.textContent = sent ? HINT : FAILED;
  if (sent) hint.removeAttribute("role");
  else hint.setAttribute("role", "alert");
});
