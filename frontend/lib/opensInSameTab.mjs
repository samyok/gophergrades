/**
 * Whether a click on a link navigates the current tab, rather than opening
 * a new tab or window or downloading the target (modifier key or
 * non-primary mouse button).
 */
export const opensInSameTab = (event) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;
