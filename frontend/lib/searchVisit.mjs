const storageKey = (entryKey) => `search-counted:${entryKey}`;

// Next gives every history entry it creates a key, kept while the search
// typed on that entry is written to its address.
const entryKey = () => window.history.state?.key;

const counted = (entry) => {
  try {
    return window.sessionStorage.getItem(storageKey(entry));
  } catch {
    return null;
  }
};

const remember = (entry, text) => {
  try {
    window.sessionStorage.setItem(storageKey(entry), text);
  } catch {
    // Without storage a search is counted again when Back returns to it.
  }
};

/**
 * Counts a search once, as the text the visitor settled on. Results are asked
 * for at every pause in typing, so `typed` and `restored` only note the latest
 * text and `settle` sends it when the visitor leaves the results: opens one,
 * goes to another page or closes the tab. What was counted is kept with the
 * history entry, so that results restored by Back, Forward or a reload are
 * not counted again, while the same text typed afresh is.
 */
export const createSearchVisit = (send) => {
  let waiting = null;

  return {
    typed: (text) => {
      // the same text asked for again (Enter, a retry) is the same search
      if (waiting?.text === text) return;
      waiting = { text, entry: entryKey(), fresh: true };
    },
    restored: (text) => {
      waiting = { text, entry: entryKey(), fresh: false };
    },
    cleared: () => {
      waiting = null;
    },
    settle: () => {
      if (waiting === null) return;
      const { text, entry, fresh } = waiting;
      waiting = null;
      if (!fresh && counted(entry) === text) return;
      send(text);
      remember(entry, text);
    },
  };
};
