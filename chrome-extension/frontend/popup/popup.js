// changes should be made
const defaultSettings = [
  {
    sectionName: "Schedule Builder",
    code: "sb",
    settings: [
      {
        name: "Display grade distribution graphs",
        code: "displayGraphsInline",
        value: true,
      },
      // {
      //   name: "Add to calendar button",
      //   code: "addToCalendarButton",
      //   value: true,
      // },
      {
        name: "Show map of classes",
        code: "showMapOfClasses",
        value: true,
      },
    ],
  },
  {
    sectionName: "MyU",
    code: "myu",
    settings: [
      {
        name: "Add to calendar button",
        code: "addToCalendarButton",
        value: true,
      },
    ],
  },
];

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
  console.log("settings", data);

  const defaultSettingCodes = defaultSettings.reduce((acc, section) => {
    section.settings.forEach((setting) => {
      acc[section.code + ":" + setting.code] = setting.value;
    });
    return acc;
  }, {});

  const settings = { ...defaultSettingCodes, ...data.settings };
  document.getElementById("settings").innerHTML = defaultSettings
    .map((section) => sectionTemplate(section, settings))
    .join("");
  document.querySelectorAll("input").forEach((input) => {
    input.addEventListener("change", (event) => {
      const settingCode = event.target.id;
      chrome.storage.sync.get("settings", (data) => {
        const settings = {
          ...data.settings,
          [settingCode]: event.target.checked,
        };
        chrome.storage.sync.set({ settings });
      });
    });
  });
});

// A page left open through an extension update still runs the old scripts,
// which neither hear a setting change nor answer a message.
const someOpenPageNeedsRefresh = async () => {
  const pages = chrome.runtime
    .getManifest()
    .content_scripts.filter((script) => script.js)
    .flatMap((script) => script.matches);
  const tabs = await chrome.tabs.query({
    url: pages,
    status: "complete",
    discarded: false,
  });
  const answers = await Promise.all(
    tabs.map((tab) =>
      chrome.tabs.sendMessage(tab.id, { type: "ping" }).then(
        () => true,
        () => false
      )
    )
  );
  return answers.includes(false);
};

chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName !== "sync" || !changes.settings) return;
  const needsRefresh = await someOpenPageNeedsRefresh();
  document.querySelector("#changes").style.display = needsRefresh
    ? "block"
    : "none";
});

document.querySelector("#version").innerText =
  chrome.runtime.getManifest().version;
