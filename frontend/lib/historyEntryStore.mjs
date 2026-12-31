/**
 * A value kept per browser history entry, for `useSyncExternalStore`: going
 * back to a page restores what the reader chose there (and so its scroll
 * position), while a fresh visit starts at `initialValue`.
 */
export const historyEntryStore = (initialValue) => {
  const valueByEntry = new Map();
  const listeners = new Set();
  // Next gives every history entry it creates a key.
  const entryKey = () => window.history.state?.key;
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => valueByEntry.get(entryKey()) ?? initialValue,
    getOnServer: () => initialValue,
    set: (value) => {
      valueByEntry.set(entryKey(), value);
      listeners.forEach((listener) => listener());
    },
  };
};
