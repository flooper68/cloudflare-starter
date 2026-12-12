import type { AuthContextValue } from "./auth-context";

export type Preferences = NonNullable<AuthContextValue["settings"]>;
export type Theme = Preferences["theme"];
type Colour = Exclude<Theme, "system">;

export function effectiveTheme(
  choice: string | undefined,
  light: boolean
): Colour {
  return choice === "light" || choice === "dark"
    ? choice
    : light
      ? "light"
      : "dark";
}

interface PreferencesIO {
  currentUser(): Promise<string | undefined>;
  read(): Promise<Preferences>;
  update(value: Preferences): Promise<Preferences>;
  paint(theme: Theme): void;
  changed(): void;
  error(message: string): void;
}

interface Snapshot {
  settings: Preferences;
  pending: boolean;
}

/** One store per signed-in document. The header, palette and form share the write lock. */
export function createThemeUpdates(
  userId: string,
  initial: Preferences,
  io: PreferencesIO,
  locks?: Pick<LockManager, "request">
) {
  let snapshot: Snapshot = { settings: initial, pending: false };
  const listeners = new Set<() => void>();
  let generation = 0;
  let refreshAfterSave = false;

  function publish(next: Snapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }
  async function read() {
    // Cookies can change in another tab while an old page still displays the first user.
    const [id, settings] = await Promise.all([io.currentUser(), io.read()]);
    if (id !== userId)
      throw new Error(
        "Your sign-in has changed. Reload this page before saving preferences."
      );
    const { theme, timezone, locale } = settings;
    return { theme, timezone, locale };
  }
  async function refresh() {
    if (snapshot.pending) {
      refreshAfterSave = true;
      return;
    }
    const request = ++generation;
    try {
      const settings = await read();
      if (request !== generation) return;
      io.paint(settings.theme);
      publish({ settings, pending: false });
    } catch {
      // A background refresh must not replace the page with guessed preferences.
    }
  }

  async function save(edits: Partial<Preferences>, preview?: Colour) {
    if (snapshot.pending) return false;
    generation++;
    const previous = snapshot.settings;
    publish({ settings: previous, pending: true });
    if (preview) io.paint(preview);
    // The API writes all three fields together. Read inside a cross-tab lock and merge only edits.
    async function write() {
      const current = await read();
      return io.update({ ...current, ...edits });
    }
    try {
      const saved = await (locks
        ? locks.request(`appearance:${userId}`, write)
        : write());
      io.paint(saved.theme);
      publish({ settings: saved, pending: false });
      io.changed();
      return true;
    } catch (error) {
      if (preview) io.paint(previous.theme);
      publish({ settings: previous, pending: false });
      io.error(
        error instanceof Error ? error.message : "Couldn’t save preferences"
      );
      return false;
    } finally {
      if (refreshAfterSave) {
        refreshAfterSave = false;
        void refresh();
      }
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    save,
  };
}
