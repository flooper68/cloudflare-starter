/** A palette save can overlap the appearance form. Keep the form’s unsaved fields. */
type Listener = (pending: boolean, saved?: "light" | "dark") => void;
const listeners = new Set<Listener>();
let pending = false;

export const themeUpdates = {
  get pending() {
    return pending;
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    listener(pending);
    return () => {
      listeners.delete(listener);
    };
  },
  start() {
    pending = true;
    for (const listener of listeners) listener(true);
  },
  finish(saved?: "light" | "dark") {
    pending = false;
    for (const listener of listeners) listener(false, saved);
  },
};
