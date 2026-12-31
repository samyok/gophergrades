const sectionTemplate = (section, settings) => `
<div class="card">
  <h2>${section.sectionName}</h2>
  <div class="settings">
    ${section.settings
      .map((setting) => settingTemplate(section.code, setting, settings))
      .join("")}
  </div>
</div>
`;

const settingTemplate = (prefix, setting, settings) => `
<div class="setting">
  <div class="round">
    <input type="checkbox" id="${prefix}:${setting.code}" name="${prefix}:${
  setting.code
}" ${settings[prefix + ":" + setting.code] ? "checked" : ""} />
    <label for="${prefix}:${setting.code}"></label>
  </div>
  <label class="light" for="${prefix}:${setting.code}">${setting.name}</label>
</div>
`;

// The same text for the same settings, whatever order they are listed in.
const settingsKey = (settings) =>
  JSON.stringify(settings, Object.keys(settings).sort());

const show = (settings) =>
  Object.entries(settings).forEach(([code, on]) => {
    const checkbox = document.getElementById(code);
    if (checkbox) checkbox.checked = on;
  });

chrome.storage.sync.get("settings", (data) => {
  const settings = withDefaultSettings(data.settings);
  document.getElementById("settings").innerHTML = defaultSettings
    .map((section) => sectionTemplate(section, settings))
    .join("");
  // The stored settings as this page last knew them. Each change is written
  // from this copy as soon as it is made, with no read in between, so a
  // change made right after another includes it instead of overwriting it.
  const stored = { ...data.settings };
  // What storage itself holds, as far as this page has been told.
  let saved = data.settings;
  // Another open popup or options page may store a change too, and only the
  // settings that write changed are taken over. News of a write this page is
  // still waiting on is skipped, so that it does not undo a change made here
  // since, except that the last one also settles what the checkboxes show.
  const beingSaved = [];
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.settings) return;
    const { oldValue = {}, newValue = {} } = changes.settings;
    saved = changes.settings.newValue;
    const key = settingsKey(newValue);
    if (beingSaved.some((written) => settingsKey(written) === key)) {
      if (key === settingsKey(beingSaved.at(-1))) show(newValue);
      return;
    }
    const changed = Object.fromEntries(
      Object.entries(newValue).filter(([code, on]) => on !== oldValue[code])
    );
    Object.assign(stored, changed);
    show(changed);
  });
  document.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", (event) => {
      stored[event.target.id] = event.target.checked;
      const written = { ...stored };
      beingSaved.push(written);
      const settle = () => beingSaved.splice(beingSaved.indexOf(written), 1);
      chrome.storage.sync.set({ settings: written }).then(settle, () => {
        const latest = written === beingSaved.at(-1);
        settle();
        // A refused write leaves storage as it was. A later change still on
        // its way carries this one with it; with none, what this write would
        // have changed goes back, on this page's copy and its checkboxes, to
        // the newest write still on its way, or to what is stored.
        if (!latest) return;
        const kept = withDefaultSettings(beingSaved.at(-1) ?? saved);
        const undone = Object.fromEntries(
          Object.entries(kept).filter(([code, on]) => on !== written[code])
        );
        Object.assign(stored, undone);
        show(undone);
      });
    });
  });
});

document.querySelector("#version").innerText =
  chrome.runtime.getManifest().version;
