import {
  ProfileMenu,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarMenuItem,
  SidebarMenuSeparator,
  SidebarSection,
  toast,
  useAppShell,
  WorkspaceSwitcher,
} from "@cloudflare-starter/ui";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  LogOut,
  UserRoundX,
} from "lucide-react";
import { Fragment, type ReactNode, useId, useState } from "react";

import { SettingsNavigation } from "@/components/settings/SettingsLayout";
import { useAuth } from "@/components/shared/spa/auth-context";
import { useWorkspace } from "@/components/shared/spa/workspace-context";

import { navIcons } from "../nav-icons";
import {
  isActiveDestination,
  type MenuEntry,
  profileMenuEntries,
  type SidebarGroup,
  sidebarDestinations,
  visibleDestinations,
  workspaceMenuEntries,
} from "../navigation";
import { signOut, stopImpersonating, useNavContext } from "../use-nav-context";

/**
 * One menu link: a router Link for app pages (client-side routing), a plain anchor for
 * another document (the docs, the component library in a new tab, the admin portal, which
 * the server checks before serving it).
 */
function MenuLink({ entry }: { readonly entry: MenuEntry }): ReactNode {
  return (
    <SidebarMenuItem asChild icon={navIcons[entry.icon]}>
      {entry.document ? (
        <a
          href={entry.to}
          target={entry.newTab ? "_blank" : undefined}
          rel={entry.newTab ? "noreferrer" : undefined}
        >
          {entry.label}
        </a>
      ) : (
        <Link to={entry.to}>{entry.label}</Link>
      )}
    </SidebarMenuItem>
  );
}

/** The sections of the profile menu: own pages, help, the admin portal. */
function profileSections(entries: readonly MenuEntry[]): MenuEntry[][] {
  const help = new Set(["component-library", "docs"]);
  return [
    entries.filter((entry) => !help.has(entry.id) && entry.id !== "admin"),
    entries.filter((entry) => help.has(entry.id)),
    entries.filter((entry) => entry.id === "admin"),
  ].filter((section) => section.length > 0);
}

/**
 * The app's navigation: the workspace menu at the top (switch, create, the workspace's
 * settings and members), pages, demos, and the profile menu in the footer (the person's
 * own pages, help, admin portal, sign out). Every entry comes from navigation.ts, the
 * source the command palette and the top bar read too.
 */
export function AppSidebar() {
  const { pathname } = useLocation();
  const { user, impersonatedBy } = useAuth();
  const { mode, list, active, switchTo, create } = useWorkspace();
  const navContext = useNavContext();
  const multi = mode === "multi";
  const { collapsed } = useAppShell();
  const demos = sidebarDestinations(navContext, "demos");
  const hub = visibleDestinations(navContext).find(
    (item) => item.id === "demos"
  );
  const inSettings = pathname.startsWith("/app/settings/");
  const [expanded, setExpanded] = useState(true);
  const linksId = useId();
  const workspaceEntries = workspaceMenuEntries(navContext);

  /** One sidebar section's entries, from the app's navigation source (navigation.ts). */
  const items = (section: SidebarGroup) =>
    sidebarDestinations(navContext, section)
      .filter((entry) => !inSettings || entry.id !== "settings")
      .map((destination) => (
        <SidebarItem
          key={destination.id}
          asChild
          inset={section === "demos" && Boolean(hub)}
          className={section === "demos" ? "max-md:px-2" : undefined}
          icon={navIcons[destination.icon]}
          active={
            destination.document
              ? undefined
              : isActiveDestination(destination, pathname)
          }
        >
          {destination.document ? (
            // A full load: the server checks access (the admin portal) before serving it.
            <a href={destination.to}>
              <span className="flex items-center justify-between">
                {destination.label}
                {!collapsed && <ArrowUpRight aria-hidden className="size-4" />}
              </span>
            </a>
          ) : (
            <Link to={destination.to}>{destination.label}</Link>
          )}
        </SidebarItem>
      ));

  async function onSwitch(workspaceId: string) {
    try {
      await switchTo(workspaceId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Switch failed");
    }
  }

  return (
    <Sidebar>
      <SidebarHeader>
        <WorkspaceSwitcher
          workspaces={list.data?.items ?? []}
          activeId={active?.id ?? ""}
          onSwitch={multi ? (id) => void onSwitch(id) : undefined}
          onCreate={multi ? create : undefined}
        >
          {workspaceEntries.length > 0
            ? workspaceEntries.map((entry) => (
                <MenuLink key={entry.id} entry={entry} />
              ))
            : undefined}
        </WorkspaceSwitcher>
      </SidebarHeader>
      <SidebarContent className="gap-4 max-md:gap-2">
        {inSettings ? (
          <>
            <SidebarSection>
              <SidebarItem asChild icon={<ArrowLeft aria-hidden />}>
                <Link to="/app/dashboard">Dashboard</Link>
              </SidebarItem>
            </SidebarSection>
            <SettingsNavigation />
          </>
        ) : (
          <>
            <SidebarSection>{items("main")}</SidebarSection>
            <SidebarSection label="Workspace">
              {items("workspace")}
            </SidebarSection>
            {hub ? (
              <div className="w-full border-t border-line pt-3 max-md:pt-1">
                <div className="flex items-center gap-1">
                  <div className="min-w-0 flex-1">
                    <SidebarSection>
                      <SidebarItem
                        asChild
                        active={
                          pathname === hub.to ||
                          ((!expanded || collapsed) &&
                            demos.some((item) => item.to === pathname))
                        }
                        className="font-semibold text-fg [&_svg]:text-accent-text"
                        icon={navIcons.demos}
                      >
                        <Link to={hub.to}>{hub.label}</Link>
                      </SidebarItem>
                    </SidebarSection>
                  </div>
                  {!collapsed && (
                    <button
                      type="button"
                      aria-label="Developer demos"
                      aria-expanded={expanded}
                      aria-controls={linksId}
                      onClick={() => setExpanded(!expanded)}
                      className="grid size-9 shrink-0 place-items-center rounded-md text-fg-muted outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-focus max-md:size-11"
                    >
                      <ChevronDown
                        aria-hidden
                        className={expanded ? "size-4" : "size-4 -rotate-90"}
                      />
                    </button>
                  )}
                </div>
                {!collapsed && (
                  <div
                    id={linksId}
                    hidden={!expanded}
                    className="max-md:[&_ul]:grid max-md:[&_ul]:grid-cols-2"
                  >
                    <SidebarSection>{items("demos")}</SidebarSection>
                  </div>
                )}
              </div>
            ) : demos.length ? (
              <SidebarSection label="Developer demos" collapsible defaultOpen>
                {items("demos")}
              </SidebarSection>
            ) : null}
          </>
        )}
        <div className="mt-auto border-t border-line pt-3 max-md:pt-1">
          <SidebarSection>
            {items("account")}
            {items("admin")}
          </SidebarSection>
        </div>
      </SidebarContent>
      {user ? (
        <SidebarFooter>
          <ProfileMenu
            name={user.name}
            email={user.email}
            image={user.image ?? undefined}
          >
            {profileSections(profileMenuEntries(navContext)).map(
              (section, index) => (
                <Fragment key={section[0]?.id ?? index}>
                  {index > 0 ? <SidebarMenuSeparator /> : null}
                  {section.map((entry) => (
                    <MenuLink key={entry.id} entry={entry} />
                  ))}
                </Fragment>
              )
            )}
            <SidebarMenuSeparator />
            {impersonatedBy ? (
              <SidebarMenuItem
                icon={<UserRoundX />}
                onSelect={() => void stopImpersonating(user.id)}
              >
                Stop impersonating
              </SidebarMenuItem>
            ) : null}
            <SidebarMenuItem icon={<LogOut />} onSelect={() => void signOut()}>
              Sign out
            </SidebarMenuItem>
          </ProfileMenu>
        </SidebarFooter>
      ) : null}
    </Sidebar>
  );
}
