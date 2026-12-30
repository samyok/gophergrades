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
  // settings that write changed are taken over. While a write of this page's
  // is on its way the news is of that write or of one before it, and is
  // skipped so that it does not undo a change made here since.
  let saving = 0;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (saving > 0 || area !== "sync" || !changes.settings) return;
    const { oldValue = {}, newValue = {} } = changes.settings;
    Object.keys(newValue)
      .filter((code) => newValue[code] !== oldValue[code])
      .forEach((code) => {
        stored[code] = newValue[code];
      });
  });
  document.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", (event) => {
      stored[event.target.id] = event.target.checked;
      saving += 1;
      chrome.storage.sync.set({ settings: { ...stored } }).finally(() => {
        saving -= 1;
      });
    });
  });
});

document.querySelector("#version").innerText =
  chrome.runtime.getManifest().version;
