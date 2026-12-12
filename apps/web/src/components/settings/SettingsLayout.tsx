import { SidebarItem, SidebarSection } from "@cloudflare-starter/ui";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  Bot,
  Building2,
  CircleUserRound,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  SunMoon,
  Webhook,
} from "lucide-react";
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

/** Settings reuses the app sidebar, leaving a single column for the form. */
export function SettingsNavigation() {
  const { impersonatedBy } = useAuth();
  const { mode, active } = useWorkspace();
  const { pathname } = useLocation();
  const visible = settingsSections.filter((item) =>
    item.visible({
      mode,
      role: active?.role,
      hasWorkspace: Boolean(active),
      impersonating: Boolean(impersonatedBy),
    })
  );
  return (
    <nav aria-label="Settings" className="flex w-full flex-col gap-5">
      {(["account", "workspace"] as const).map((group) => {
        const sections = visible.filter((item) => item.group === group);
        if (!sections.length) return null;
        return (
          <SidebarSection
            key={group}
            label={group === "account" ? "Personal" : "Workspace"}
          >
            {sections.map((item) => {
              const Icon = icons[item.id] ?? CircleUserRound;
              return (
                <SidebarItem
                  key={item.id}
                  asChild
                  active={pathname === item.to}
                  icon={<Icon aria-hidden />}
                >
                  <Link to={item.to}>{item.label}</Link>
                </SidebarItem>
              );
            })}
          </SidebarSection>
        );
      })}
    </nav>
  );
}

export function SettingsLayout() {
  return (
    <section className="mx-auto w-full max-w-3xl">
      <h1 className="sr-only">Settings</h1>
      <Outlet />
    </section>
  );
}
