import { withSearchQuery } from "./searchHistory.mjs";

// The address that brings the results for `text` back to this page, which
// is where Back, Forward and a reload find them again.
const addressOf = (text) => withSearchQuery(window.location.href, text);
const storageKey = (address) => `search-counted:${address}`;

const counted = (address) => {
  try {
    return window.sessionStorage.getItem(storageKey(address)) !== null;
  } catch {
    return false;
  }
};

const remember = (address) => {
  try {
    window.sessionStorage.setItem(storageKey(address), "1");
  } catch {
    // Without storage a search is counted again when Back returns to it.
  }
};

/**
 * Counts a search once, as the text the visitor settled on. Results are asked
 * for at every pause in typing, so `typed` and `restored` only note the latest
 * text and `settle` sends it when the visitor is done with the results:
 * opens one, goes to another page, closes the tab or clears the box. What
 * was counted is kept for the tab by the address of its results, so that
 * results restored by Back, Forward or a reload are not counted again, while
 * the same text typed afresh is.
 */
export const createSearchVisit = (send) => {
  let waiting = null;

  return {
    typed: (text) => {
      // the same text asked for again (Enter, a retry) is the same search
      if (waiting?.text === text) return;
      waiting = { text, address: addressOf(text), fresh: true };
    },
    restored: (text) => {
      waiting = { text, address: addressOf(text), fresh: false };
    },
    settle: () => {
      if (waiting === null) return;
      const { text, address, fresh } = waiting;
      waiting = null;
      if (!fresh && counted(address)) return;
      send(text);
      remember(address);
    },
  };
};
