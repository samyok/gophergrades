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

chrome.storage.sync.get("settings", (data) => {
  const settings = withDefaultSettings(data.settings);
  document.getElementById("settings").innerHTML = defaultSettings
    .map((section) => sectionTemplate(section, settings))
    .join("");
  // The stored settings as this page last knew them. Each change is written
  // from this copy as soon as it is made, with no read in between, so a
  // change made right after another includes it instead of overwriting it.
  const stored = { ...data.settings };
  // Another open popup or options page may store a change too, and only the
  // settings that write changed are taken over. News of a write this page is
  // still waiting on is skipped, so that it does not undo a change made here
  // since.
  const beingSaved = [];
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.settings) return;
    const { oldValue = {}, newValue = {} } = changes.settings;
    if (beingSaved.includes(settingsKey(newValue))) return;
    Object.keys(newValue)
      .filter((code) => newValue[code] !== oldValue[code])
      .forEach((code) => {
        stored[code] = newValue[code];
        const checkbox = document.getElementById(code);
        if (checkbox) checkbox.checked = newValue[code];
      });
  });
  document.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", (event) => {
      stored[event.target.id] = event.target.checked;
      const key = settingsKey(stored);
      beingSaved.push(key);
      chrome.storage.sync.set({ settings: { ...stored } }).finally(() => {
        beingSaved.splice(beingSaved.indexOf(key), 1);
      });
    });
  });
});

document.querySelector("#version").innerText =
  chrome.runtime.getManifest().version;
