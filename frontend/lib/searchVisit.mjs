/**
 * Counts a search once, as the text the visitor settled on. Results are asked
 * for at every pause in typing, so `shown` only remembers the latest text;
 * `settle` sends it when the visitor leaves the results (opens one, goes to
 * another page or closes the tab). Coming Back to results already counted
 * shows them again without counting them again.
 */
export const createSearchVisit = (send) => {
  let waiting = null;
  let counted = null;

  return {
    shown: (text) => {
      waiting = text;
    },
    cleared: () => {
      waiting = null;
    },
    settle: () => {
      if (waiting === null) return;
      if (waiting !== counted) send(waiting);
      counted = waiting;
      waiting = null;
    },
  };
};
