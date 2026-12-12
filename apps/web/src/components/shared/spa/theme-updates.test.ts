import { describe, expect, it, vi } from "vitest";
import {
  createThemeUpdates,
  effectiveTheme,
  type Preferences,
} from "./theme-updates";

const initial: Preferences = { theme: "system", locale: "en", timezone: "UTC" };
function setup() {
  const io = {
    currentUser: vi.fn(async (): Promise<string | undefined> => "owner"),
    read: vi.fn(async () => initial),
    update: vi.fn(async (value: Preferences) => value),
    paint: vi.fn(),
    changed: vi.fn(),
    error: vi.fn(),
  };
  return { io, store: createThemeUpdates("owner", initial, io) };
}

describe("signed-in appearance", () => {
  it("tracks the system until a specific theme is selected", () => {
    expect(effectiveTheme(undefined, false)).toBe("dark");
    expect(effectiveTheme(undefined, true)).toBe("light");
    expect(effectiveTheme("light", false)).toBe("light");
    expect(effectiveTheme("dark", true)).toBe("dark");
  });
  it("previews immediately and merges into fresh settings without overlapping another save", async () => {
    const { io, store } = setup();
    io.read.mockResolvedValue({
      theme: "system",
      locale: "cs-CZ",
      timezone: "Europe/Prague",
    });
    const writing = store.save({ theme: "dark" }, "dark");
    expect(io.paint).toHaveBeenCalledWith("dark");
    expect(store.getSnapshot().pending).toBe(true);
    expect(await store.save({ theme: "light" }, "light")).toBe(false);
    expect(await writing).toBe(true);
    expect(io.update).toHaveBeenCalledExactlyOnceWith({
      theme: "dark",
      locale: "cs-CZ",
      timezone: "Europe/Prague",
    });
    expect(io.changed).toHaveBeenCalledOnce();
    expect(store.getSnapshot().pending).toBe(false);
  });
  it("restores the system choice if persistence fails and leaves other tabs alone", async () => {
    const { io, store } = setup();
    io.update.mockRejectedValue(new Error("offline"));
    expect(await store.save({ theme: "light" }, "light")).toBe(false);
    expect(io.paint.mock.calls).toEqual([["light"], ["system"]]);
    expect(io.changed).not.toHaveBeenCalled();
    expect(store.getSnapshot()).toEqual({ settings: initial, pending: false });
  });
  it("does not apply or overwrite the next account's preferences in a stale tab", async () => {
    const { io, store } = setup();
    io.currentUser.mockResolvedValue("other");
    io.read.mockResolvedValue({ ...initial, theme: "light" });
    await store.refresh();
    expect(io.paint).not.toHaveBeenCalled();
    expect(await store.save({ theme: "dark" }, "dark")).toBe(false);
    expect(io.update).not.toHaveBeenCalled();
    expect(store.getSnapshot().settings).toEqual(initial);
  });
  it("discards a stale refresh that completes after a more recent write", async () => {
    const { io, store } = setup();
    const earlier = Promise.withResolvers<Preferences>();
    io.read.mockReturnValueOnce(earlier.promise);
    const refreshing = store.refresh();
    await store.save({ theme: "dark" }, "dark");
    earlier.resolve(initial);
    await refreshing;
    expect(store.getSnapshot().settings.theme).toBe("dark");
  });
  it("reconciles an invalidation during a write without replaying it to the other tab", async () => {
    const { io, store } = setup();
    const changed: Preferences = {
      theme: "dark",
      locale: "es",
      timezone: "UTC",
    };
    io.read.mockResolvedValueOnce(initial).mockResolvedValueOnce(changed);
    const writing = store.save({ theme: "dark" }, "dark");
    await store.refresh();
    await writing;
    await vi.waitFor(() =>
      expect(store.getSnapshot().settings).toEqual(changed)
    );
    expect(io.changed).toHaveBeenCalledOnce();
  });
});
