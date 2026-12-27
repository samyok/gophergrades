// The extension's settings and their defaults: the one list the popup, the
// background script and every content script read.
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

// each setting's default, under the key it is stored with
const defaultSettingValues = Object.fromEntries(
  defaultSettings.flatMap((section) =>
    section.settings.map((setting) => [
      `${section.code}:${setting.code}`,
      setting.value,
    ])
  )
);

// the stored settings, with the default for every setting that is not stored
const withDefaultSettings = (storedSettings) => ({
  ...defaultSettingValues,
  ...storedSettings,
});
