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
  document.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", (event) => {
      const { id, checked } = event.target;
      // Changes are saved one at a time, across every open popup and options
      // page, so each starts from the settings the one before it stored
      // instead of overwriting them.
      navigator.locks.request("settings", async () => {
        const stored = await chrome.storage.sync.get("settings");
        await chrome.storage.sync.set({
          settings: { ...stored.settings, [id]: checked },
        });
      });
    });
  });
});

document.querySelector("#version").innerText =
  chrome.runtime.getManifest().version;
