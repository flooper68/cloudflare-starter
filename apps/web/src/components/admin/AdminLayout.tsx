import {
  brand,
  ProfileMenu,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarMenuItem,
  SidebarMenuSeparator,
  SidebarSection,
  Toaster,
  useAppShell,
} from "@cloudflare-starter/ui";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { ArrowLeft, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useEffect } from "react";
import { signOut } from "@/components/app/use-nav-context";
import { useAuth } from "@/components/shared/spa/auth-context";
import {
  PageBody,
  WorkspaceHeader,
  WorkspaceShell,
} from "@/components/shared/spa/WorkspaceShell";
import {
  type AdminNavItem,
  adminGroups,
  adminNav,
  adminSections,
} from "./admin-nav";

function current(item: AdminNavItem, path: string) {
  return path === item.to || path.startsWith(`${item.to}/`);
}

function AdminSidebar() {
  const { pathname } = useLocation();
  const { user, workspace } = useAuth();
  const { collapsed } = useAppShell();
  const items = adminSections(workspace.mode);
  const links = (group: AdminNavItem["group"]) =>
    items
      .filter((item) => item.group === group)
      .map((item) => (
        <SidebarItem
          key={item.to}
          asChild
          icon={item.icon}
          active={current(item, pathname)}
        >
          <Link to={item.to}>{item.label}</Link>
        </SidebarItem>
      ));
  return (
    <Sidebar aria-label="Admin">
      <SidebarHeader>
        <span className="flex min-h-10 items-center gap-2.5 px-1.5 text-sm font-semibold text-fg">
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-accent text-accent-fg">
            <ShieldCheck aria-hidden className="size-4" />
          </span>
          <span className={collapsed ? "sr-only" : undefined}>
            Admin portal
          </span>
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarSection>{links(null)}</SidebarSection>
        {adminGroups.map((group) => (
          <SidebarSection key={group} label={group}>
            {links(group)}
          </SidebarSection>
        ))}
        <div className="mt-auto border-t border-line pt-3">
          <SidebarSection>
            <SidebarItem asChild icon={<ArrowLeft />}>
              <a href="/app/dashboard">Back to the app</a>
            </SidebarItem>
          </SidebarSection>
        </div>
      </SidebarContent>
      {user && (
        <SidebarFooter>
          <ProfileMenu
            name={user.name}
            email={user.email}
            image={user.image ?? undefined}
          >
            <SidebarMenuItem asChild icon={<UserRound />}>
              <a href="/app/settings/account">Account settings</a>
            </SidebarMenuItem>
            <SidebarMenuSeparator />
            <SidebarMenuItem icon={<LogOut />} onSelect={() => void signOut()}>
              Sign out
            </SidebarMenuItem>
          </ProfileMenu>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}

export function AdminLayout() {
  const { pathname } = useLocation();
  const title =
    adminNav.find((item) => current(item, pathname))?.label ?? "Admin";
  useEffect(() => {
    document.title = [title, "Admin", brand.name].join(brand.titleSeparator);
  }, [title]);
  return (
    <WorkspaceShell sidebar={<AdminSidebar />}>
      <WorkspaceHeader section="Admin" title={title} />
      <PageBody wide>
        <Outlet />
      </PageBody>
      <Toaster />
    </WorkspaceShell>
  );
}
