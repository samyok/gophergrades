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

const answers = (tabId) =>
  chrome.tabs.sendMessage(tabId, { type: "ping" }).then(
    () => true,
    () => false
  );

// A page left open through an extension update still runs the old scripts,
// which neither hear a setting change nor answer a message. A page that is
// still loading may only not have its scripts yet, so it is asked again, for
// about two seconds at most.
const hearsChanges = async (tabId) => {
  for (let asked = 1; ; asked++) {
    if (await answers(tabId)) return true;
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    // closed or never loaded: it has nothing to refresh
    if (!tab || tab.status === "unloaded") return true;
    if (asked > 1 && (tab.status === "complete" || asked === 5)) return false;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
};

const someOpenPageNeedsRefresh = async () => {
  const pages = chrome.runtime
    .getManifest()
    .content_scripts.filter((script) => script.js)
    .flatMap((script) => script.matches);
  const tabs = await chrome.tabs.query({ url: pages });
  const heard = await Promise.all(tabs.map((tab) => hearsChanges(tab.id)));
  return heard.includes(false);
};

const showRefreshNoticeIfNeeded = async () => {
  const needsRefresh = await someOpenPageNeedsRefresh();
  document.querySelector("#changes").style.display = needsRefresh
    ? "block"
    : "none";
};

// also on opening: the page may have missed a change made in an earlier popup
showRefreshNoticeIfNeeded();

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes.settings) showRefreshNoticeIfNeeded();
});

document.querySelector("#version").innerText =
  chrome.runtime.getManifest().version;
