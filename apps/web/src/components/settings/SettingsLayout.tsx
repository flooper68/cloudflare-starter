import { cn } from "@cloudflare-starter/ui";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  Bot,
  Building2,
  ChevronDown,
  CircleUserRound,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  SunMoon,
  Webhook,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { settingsSections } from "./sections";

const icons: Record<string, typeof Bot> = {
  account: CircleUserRound,
  appearance: SunMoon,
  security: ShieldCheck,
  "connected-agents": Bot,
  privacy: LockKeyhole,
  workspace: Building2,
  webhooks: Webhook,
  "api-keys": KeyRound,
};

export function SettingsLayout() {
  const { impersonatedBy } = useAuth();
  const { mode, active } = useWorkspace();
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const visible = settingsSections.filter((item) =>
    item.visible({
      mode,
      role: active?.role,
      hasWorkspace: Boolean(active),
      impersonating: Boolean(impersonatedBy),
    })
  );
  const current = visible.find((item) => item.to === pathname);
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight text-fg max-lg:sr-only">
        Settings
      </h1>
      <div className="grid items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Settings" className="min-w-0">
          <button
            type="button"
            ref={trigger}
            aria-expanded={expanded}
            aria-controls={id}
            onClick={() => setExpanded(!expanded)}
            className="flex min-h-11 w-full items-center gap-2 rounded-md border border-line bg-surface-raised px-3 text-sm text-fg outline-none focus-visible:ring-2 focus-visible:ring-focus lg:hidden"
          >
            <span className="text-fg-muted">Settings</span>
            <span className="text-fg-subtle" aria-hidden>
              /
            </span>
            <span className="truncate font-medium">
              {current?.label ?? "Sections"}
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                "ml-auto size-4 shrink-0",
                expanded && "rotate-180"
              )}
            />
          </button>
          <div
            id={id}
            className={cn(
              "space-y-5 max-lg:mt-2 max-lg:rounded-lg max-lg:border max-lg:border-line max-lg:bg-surface-raised max-lg:p-3",
              !expanded && "max-lg:hidden"
            )}
          >
            {(["account", "workspace"] as const).map((group) => {
              const sections = visible.filter((item) => item.group === group);
              if (!sections.length) return null;
              const heading = group === "account" ? "Personal" : "Workspace";
              return (
                <div key={group}>
                  <p className="mb-1.5 px-2.5 text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                    {heading}
                  </p>
                  <ul aria-label={heading} className="space-y-0.5">
                    {sections.map((item) => {
                      const Icon = icons[item.id] ?? CircleUserRound;
                      const selected = pathname === item.to;
                      return (
                        <li key={item.id}>
                          <Link
                            to={item.to}
                            aria-current={selected ? "page" : undefined}
                            onClick={() => {
                              if (expanded) {
                                setExpanded(false);
                                trigger.current?.focus();
                              }
                            }}
                            className={cn(
                              "flex min-h-9 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus max-lg:min-h-11",
                              selected
                                ? "bg-accent-subtle font-semibold text-fg"
                                : "text-fg-muted hover:bg-hover hover:text-fg"
                            )}
                          >
                            <Icon
                              aria-hidden
                              className={cn(
                                "size-4 shrink-0",
                                selected && "text-accent-text"
                              )}
                            />
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </section>
  );
}
