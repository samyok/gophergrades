import { disabledPages } from "./disabledPages.mjs";

const searchDurations = {
  enter: 0.3,
  exit: 0.75,
};

// `name` and `avatar_url` are shown until GitHub's own have loaded.
const footerOverrides = {
  samyok: {
    name: "Samyok Nepal",
    avatar_url: "https://avatars.githubusercontent.com/u/23159019?v=4",
    big: true,
    index: 0,
    role: "Website/Infrastructure Lead",
    linkedin: "https://www.linkedin.com/in/samyok",
    website: "https://yok.dev",
    github: "https://github.com/samyok",
  },
  "Kanishk-K": {
    name: "Kanishk Kacholia",
    avatar_url: "https://avatars.githubusercontent.com/u/64181873?v=4",
    big: true,
    index: 10,
    role: "Backend/Data Lead",
    linkedin: "https://www.linkedin.com/in/kanishk-kacholia/",
    website: "https://www.kanishkkacholia.com/",
    github: "https://github.com/kanishk-k",
  },
  JosephMcIndoo: {
    name: "Joey",
    avatar_url: "https://avatars.githubusercontent.com/u/55218411?v=4",
    big: true,
    index: 20,
    role: "Feature Engineering",
    linkedin: "https://www.linkedin.com/in/joeyjosephmcindoo/",
    github: "https://github.com/JosephMcIndoo",
  },
};

// The newest term in ProcessedData.db; update it with each data import.
const latestTerm = "Summer 2026";

export { searchDurations, disabledPages, footerOverrides, latestTerm };
