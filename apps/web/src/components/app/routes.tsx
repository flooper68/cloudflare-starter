import {
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router";

import { adminLayoutRoute, adminRoutes } from "@/components/admin/routes";
import {
  settingsLayoutRoute,
  settingsRoutes,
} from "@/components/settings/routes";
import { appLayoutRoute } from "./layout-route";
import { NoteDetailPage } from "./notes/NoteDetailPage";
import { NotesPage } from "./notes/NotesPage";
import { BillingPage } from "./pages/BillingPage";
import { ContainerDemoPage } from "./pages/ContainerDemoPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DemosPage } from "./pages/DemosPage";
import { EmailDemoPage } from "./pages/EmailDemoPage";
import { FeedbackPage } from "./pages/FeedbackPage";
import { MembersPage } from "./pages/MembersPage";
import { NotificationPreferencesPage } from "./pages/NotificationPreferencesPage";
import { NotificationsPage } from "./pages/NotificationsPage";

import { QueueDemoPage } from "./pages/QueueDemoPage";
import { TrashPage } from "./pages/TrashPage";
import { UploadDemoPage } from "./pages/UploadDemoPage";
import { rootRoute } from "./root-route";
import { TasksPage } from "./tasks/TasksPage";

const appIndexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app",
  beforeLoad: () => {
    throw redirect({ to: "/app/dashboard" });
  },
});

const dashboardRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/dashboard",
  component: DashboardPage,
});

const agentsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/agents",
  validateSearch: (search: Record<string, unknown>): { connect?: true } =>
    search.connect === true ? { connect: true } : {},
  component: lazyRouteComponent(
    () => import("./agents/AgentsPage"),
    "AgentsPage"
  ),
});

const profileRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/profile",
  beforeLoad: () => {
    throw redirect({ to: "/app/settings/account" });
  },
});

/** `?invite=true` opens the invite dialog (the command palette's "Invite member"). */
const membersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/members",
  validateSearch: (search: Record<string, unknown>): { invite?: true } =>
    search.invite === true ? { invite: true } : {},
  component: MembersPage,
});

const feedbackRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/feedback",
  component: FeedbackPage,
});

const billingRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/billing",
  component: BillingPage,
});

const trashRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/trash",
  component: TrashPage,
});

// Placeholder apps: where a project's product goes (Notes is a real feature, Tasks sample data).
/** `?new=true` opens the new-note form (the command palette's "New note"). */
const notesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/notes",
  validateSearch: (search: Record<string, unknown>): { new?: true } =>
    search.new === true ? { new: true } : {},
  component: NotesPage,
});

const noteRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/notes/$noteId",
  component: NoteDetailPage,
});

const tasksRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/tasks",
  component: TasksPage,
});

const demosRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/demos",
  component: DemosPage,
});

const uploadDemoRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/upload-demo",
  component: UploadDemoPage,
});

const queueDemoRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/queue-demo",
  component: QueueDemoPage,
});

const emailDemoRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/email-demo",
  component: EmailDemoPage,
});

const containerDemoRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/container-demo",
  component: ContainerDemoPage,
  // `?run=<id>` opens a run (the finished notification links here).
  validateSearch: (search: Record<string, unknown>): { run?: string } =>
    typeof search.run === "string" ? { run: search.run } : {},
});

const notificationsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/notifications",
  component: NotificationsPage,
});

const notificationPreferencesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/app/notifications/preferences",
  component: NotificationPreferencesPage,
});

const routeTree = rootRoute.addChildren([
  appLayoutRoute.addChildren([
    settingsLayoutRoute.addChildren(settingsRoutes),
    appIndexRoute,
    dashboardRoute,
    agentsRoute,
    profileRoute,
    membersRoute,
    billingRoute,
    trashRoute,
    feedbackRoute,
    notesRoute,
    noteRoute,
    tasksRoute,
    demosRoute,
    uploadDemoRoute,
    queueDemoRoute,
    emailDemoRoute,
    containerDemoRoute,
    notificationsRoute,
    notificationPreferencesRoute,
  ]),
  // The admin portal (/admin/*): its pages are the adminRoutes array.
  adminLayoutRoute.addChildren(adminRoutes),
]);

export function createAppRouter() {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;
