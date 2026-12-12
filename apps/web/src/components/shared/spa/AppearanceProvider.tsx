import { toast } from "@cloudflare-starter/ui";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { authClient } from "@/lib/auth-client";
import { trpc } from "@/lib/trpc/client";
import { useAuth } from "./auth-context";
import {
  createThemeUpdates,
  effectiveTheme,
  type Preferences,
} from "./theme-updates";

interface Appearance {
  settings: Preferences;
  pending: boolean;
  nextTheme: "light" | "dark";
  toggleTheme(): Promise<boolean>;
  save(edits: Partial<Preferences>): Promise<boolean>;
}
const Context = createContext<Appearance | null>(null);

export function useAppearance() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing appearance provider");
  return value;
}

function currentColour() {
  return effectiveTheme(
    document.documentElement.dataset.theme,
    window.matchMedia("(prefers-color-scheme: light)").matches
  );
}
function watchColour(notify: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: light)");
  media.addEventListener("change", notify);
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => {
    observer.disconnect();
    media.removeEventListener("change", notify);
  };
}

/** The signed-in theme follows the account, independent of the public site's local setting. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { user, settings } = useAuth();
  const userId = user?.id;
  const channel = useRef<BroadcastChannel | null>(null);
  const [store] = useState(() => {
    if (!userId) throw new Error("Appearance requires a signed-in user");
    return createThemeUpdates(
      userId,
      settings ?? { theme: "system", locale: "en", timezone: "UTC" },
      {
        currentUser: async () => (await authClient.getSession()).data?.user.id,
        read: () => trpc.account.settings.get.query(),
        update: (value) => trpc.account.settings.update.mutate(value),
        paint(theme) {
          if (theme === "system") delete document.documentElement.dataset.theme;
          else document.documentElement.dataset.theme = theme;
        },
        changed: () => channel.current?.postMessage("saved"),
        error: (message) => toast.error(message),
      },
      navigator.locks
    );
  });

  useEffect(() => {
    function onRestore(event: PageTransitionEvent) {
      if (event.persisted) void store.refresh();
    }
    function onVisible() {
      if (document.visibilityState === "visible") void store.refresh();
    }
    // No preferences in shared storage. Invalidation only, scoped to this signed-in account.
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel(`appearance:${userId}`);
      channel.current.onmessage = () => void store.refresh();
    } else document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onRestore);
    return () => {
      channel.current?.close();
      channel.current = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onRestore);
    };
  }, [store, userId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => {
    document.documentElement.lang = state.settings.locale;
  }, [state.settings.locale]);
  const current = useSyncExternalStore(watchColour, currentColour);
  const nextTheme = current === "dark" ? "light" : "dark";
  const { save } = store;
  return (
    <Context.Provider
      value={{
        ...state,
        nextTheme,
        save,
        toggleTheme: () => save({ theme: nextTheme }, nextTheme),
      }}
    >
      {children}
    </Context.Provider>
  );
}
