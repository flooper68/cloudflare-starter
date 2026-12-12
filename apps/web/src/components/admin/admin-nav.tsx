import {
  BarChart3,
  Building2,
  FileKey2,
  Flag,
  LayoutDashboard,
  MessageSquareText,
  ScrollText,
  Settings,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

export const adminGroups = ["Insights", "People", "Platform"] as const;

export interface AdminNavItem {
  readonly to: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly group: (typeof adminGroups)[number] | null;
  readonly detail: string;
  readonly workspaces?: boolean;
}

/** One source for the sidebar, overview guide, page labels and visibility. */
export const adminNav: readonly AdminNavItem[] = [
  {
    to: "/admin/overview",
    label: "Overview",
    icon: <LayoutDashboard />,
    group: null,
    detail: "Check service health and account activity.",
  },
  {
    to: "/admin/analytics",
    label: "Analytics",
    icon: <BarChart3 />,
    group: "Insights",
    detail: "Follow visits, sign-ups and feature use.",
  },
  {
    to: "/admin/feedback",
    label: "Feedback",
    icon: <MessageSquareText />,
    group: "Insights",
    detail: "Read messages and view screenshots.",
  },
  {
    to: "/admin/users",
    label: "Users",
    icon: <Users />,
    group: "People",
    detail: "Find accounts and manage access.",
  },
  {
    to: "/admin/workspaces",
    label: "Workspaces",
    icon: <Building2 />,
    group: "People",
    detail: "Review members, ownership and usage.",
    workspaces: true,
  },
  {
    to: "/admin/data-requests",
    label: "Data requests",
    icon: <FileKey2 />,
    group: "People",
    detail: "Handle data exports and erasure.",
  },
  {
    to: "/admin/audit",
    label: "Audit log",
    icon: <ScrollText />,
    group: "Platform",
    detail: "Trace changes to people and records.",
  },
  {
    to: "/admin/flags",
    label: "Feature flags",
    icon: <Flag />,
    group: "Platform",
    detail: "Control which features are available.",
  },
  {
    to: "/admin/settings",
    label: "Settings",
    icon: <Settings />,
    group: "Platform",
    detail: "Inspect this deployment’s configuration.",
  },
];

export function adminSections(mode: "multi" | "single" | "personal") {
  return adminNav.filter((item) => !item.workspaces || mode !== "personal");
}
