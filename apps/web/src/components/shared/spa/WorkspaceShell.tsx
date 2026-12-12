import { AppShell, AppTopBar, cn } from "@cloudflare-starter/ui";
import { useLocation } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { ThemeToggle } from "./ThemeToggle";

const RAIL_KEY = "sidebar-collapsed";

function initialRail() {
  try {
    return sessionStorage.getItem(RAIL_KEY) === "true";
  } catch {
    return false;
  }
}

function rememberRail(value: boolean) {
  try {
    sessionStorage.setItem(RAIL_KEY, String(value));
  } catch {
    // The in-memory sidebar still works with storage disabled.
  }
}

/** App and admin are separate documents. Keep navigation preferences between them. */
export function WorkspaceShell({
  sidebar,
  children,
}: {
  readonly sidebar: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <AppShell
      sidebar={sidebar}
      defaultCollapsed={initialRail()}
      onCollapsedChange={rememberRail}
    >
      {children}
    </AppShell>
  );
}

export function WorkspaceHeader({
  section,
  title,
  beforeTheme,
  afterTheme,
}: {
  readonly section?: ReactNode;
  readonly title: string;
  readonly beforeTheme?: ReactNode;
  readonly afterTheme?: ReactNode;
}) {
  return (
    <AppTopBar
      title={
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="mr-1 h-4 w-px shrink-0 bg-line max-sm:hidden" />
          {section && (
            <span className="hidden shrink-0 items-center gap-2 text-fg-muted sm:flex">
              {section}
              <ChevronRight className="size-3.5 text-fg-subtle" aria-hidden />
            </span>
          )}
          <span className="truncate font-semibold text-fg" title={title}>
            {title}
          </span>
        </div>
      }
      actions={
        <>
          {beforeTheme}
          <ThemeToggle />
          {afterTheme}
        </>
      }
    />
  );
}

/** Only the content scrolls. A page selected from a long overview starts at the top. */
export function PageBody({
  children,
  wide = false,
}: {
  readonly children: ReactNode;
  readonly wide?: boolean;
}) {
  const { pathname } = useLocation();
  const scroll = useRef<HTMLDivElement>(null);
  const previous = useRef(pathname);
  useLayoutEffect(() => {
    if (previous.current !== pathname) scroll.current?.scrollTo(0, 0);
    previous.current = pathname;
  }, [pathname]);
  return (
    <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto">
      <div
        className={cn(
          "mx-auto flex flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8 lg:px-8",
          wide ? "max-w-6xl" : "max-w-5xl"
        )}
      >
        {children}
      </div>
    </div>
  );
}
