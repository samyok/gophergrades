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
    if (text === null) window.sessionStorage.removeItem(storageKey(entry));
    else window.sessionStorage.setItem(storageKey(entry), text);
  } catch {
    // Without storage a search is counted again when Back returns to it.
  }
};

/**
 * Counts a search once, as the text the visitor settled on. Results are asked
 * for at every pause in typing, so `shown` only notes the latest text and
 * `settle` sends it when the visitor leaves the results: opens one, goes to
 * another page or closes the tab. What was counted is kept with the history
 * entry, so that Back, Forward or a reload showing the same results again
 * does not count them again, while the same text searched afresh does.
 */
export const createSearchVisit = (send) => {
  let waiting = null;

  return {
    shown: (text) => {
      waiting = { text, entry: entryKey() };
    },
    cleared: () => {
      waiting = null;
      remember(entryKey(), null);
    },
    settle: () => {
      if (waiting === null) return;
      const { text, entry } = waiting;
      waiting = null;
      if (counted(entry) === text) return;
      send(text);
      remember(entry, text);
    },
  };
};
