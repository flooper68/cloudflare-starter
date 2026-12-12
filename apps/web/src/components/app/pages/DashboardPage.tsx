import {
  Button,
  type ChecklistStep,
  DataState,
  GettingStartedChecklist,
  GettingStartedChecklistSkeleton,
} from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  FileText,
  KeyRound,
  Layers,
  Plus,
  Webhook,
} from "lucide-react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { GuideLink, SectionGuide } from "@/components/shared/spa/SectionGuide";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { clientCan } from "@/lib/workspace-permissions";
import { navIcons } from "../nav-icons";
import { visibleDestinations } from "../navigation";
import { useNavContext } from "../use-nav-context";

/** What the checklist reads: the user's security state and the workspace's members. */
function useChecklist(workspaceId: string, shared: boolean) {
  return useAsync(async () => {
    const [security, members, notes] = await Promise.all([
      trpc.account.security.status.query(),
      shared
        ? trpc.workspace.members.list.query({ workspaceId })
        : Promise.resolve({ items: [] }),
      trpc.notes.list.query({ workspaceId, limit: 1 }),
    ]);
    return {
      emailVerified: security.emailVerified,
      secondFactor: security.enrolled || security.passkeys.length > 0,
      members: members.items.length,
      notes: notes.items.length,
    };
  }, `checklist:${workspaceId}:${shared}`);
}

function action(
  to:
    | "/app/members"
    | "/app/settings/security"
    | "/app/notes"
    | "/verify-email",
  label: string
) {
  return (
    <Button asChild size="sm">
      {/* /verify-email is an Astro page: a full load, not an SPA route. */}
      {to === "/verify-email" ? (
        <a href={to}>
          {label}
          <ArrowUpRight aria-hidden />
        </a>
      ) : (
        <Link to={to}>
          {label}
          <ArrowRight aria-hidden />
        </Link>
      )}
    </Button>
  );
}

// All links use the same permission checks as the command palette.
function WorkspaceGuide() {
  const destinations = visibleDestinations(useNavContext());
  const byId = new Map(destinations.map((item) => [item.id, item]));
  const rows = [
    [
      "notes",
      "Write and search notes, then discuss them with your team.",
      "accent",
    ],
    ["tasks", "Explore a sample project in board or list view.", "info"],
    ["members", "See who belongs to your workspace.", "accent"],
    ["billing", "Check your plan, usage and limits.", "warning"],
    ["trash", "Restore deleted notes and files.", "neutral"],
  ] as const;
  const integrations = [
    [
      "settings-connected-agents",
      "Connected agents",
      "Review which agents can act on your behalf.",
      <Bot key="agents" />,
    ],
    [
      "settings-api-keys",
      "API keys",
      "Give a script limited access to this workspace’s notes.",
      <KeyRound key="keys" />,
    ],
    [
      "settings-webhooks",
      "Webhooks",
      "Send signed events when notes change.",
      <Webhook key="hooks" />,
    ],
  ] as const;
  return (
    <div className="min-w-0 space-y-5">
      <SectionGuide title="Explore your workspace">
        {rows.map(([id, detail, tone]) => {
          const item = byId.get(id);
          return (
            item && (
              <GuideLink
                key={item.id}
                icon={navIcons[item.icon]}
                label={item.label}
                detail={detail}
                to={item.to}
                tone={tone}
              />
            )
          );
        })}
      </SectionGuide>
      <SectionGuide title="Connections">
        {integrations.map(([id, label, detail, icon]) => {
          const item = byId.get(id);
          return (
            item && (
              <GuideLink
                key={item.id}
                icon={icon}
                label={label}
                detail={detail}
                to={item.to}
                tone="neutral"
              />
            )
          );
        })}
      </SectionGuide>
    </div>
  );
}

function AccountGuide() {
  const items = visibleDestinations(useNavContext());
  const guide = [
    [
      "notifications",
      "Notifications",
      "Open the bell for updates, your inbox and email preferences.",
    ],
    [
      "settings",
      "Settings",
      "Manage your profile, security, privacy and appearance.",
    ],
    ["feedback", "Feedback", "Share an idea or a screenshot with the admins."],
    ["admin", "Admin portal", "Manage the platform across all workspaces."],
  ] as const;
  return (
    <SectionGuide title="Account and support">
      {guide.map(([id, label, detail]) => {
        const item = items.find((d) => d.id === id);
        return (
          item && (
            <GuideLink
              key={id}
              icon={navIcons[item.icon]}
              label={label}
              detail={detail}
              to={item.to}
              reloadDocument={item.document}
              tone="neutral"
            />
          )
        );
      })}
    </SectionGuide>
  );
}

/** An overview of the workspace, personal settings and the people who can manage them. */
export function DashboardPage() {
  const { user, workspace } = useAuth();
  const { active } = useWorkspace();
  const shared = workspace.mode !== "personal" && active?.kind === "shared";
  const canInvite = clientCan(active?.role, "invitations.manage");
  const checklist = useChecklist(active?.id ?? "", shared && canInvite);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-fg [overflow-wrap:anywhere] sm:text-3xl">
            Welcome{user?.name ? `, ${user.name}` : ""}
          </h1>
          <p className="text-base text-fg-muted [overflow-wrap:anywhere]">
            Your guide to {active?.name ?? "this workspace"}.
          </p>
        </div>
        {clientCan(active?.role, "notes.write") && (
          <Button asChild size="lg" variant="primary">
            <Link to="/app/notes" search={{ new: true }}>
              <Plus aria-hidden />
              New note
            </Link>
          </Button>
        )}
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[1.14fr_1fr]">
        <WorkspaceGuide />
        <div className="min-w-0 space-y-5">
          <DataState
            status={checklist.status}
            data={checklist.data}
            error={checklist.error}
            onRetry={checklist.refetch}
            isEmpty={() => false}
            loading={<GettingStartedChecklistSkeleton rows={4} />}
            empty={null}
          >
            {(state) => {
              const steps: ChecklistStep[] = [
                {
                  id: "verify-email",
                  title: "Verify your email",
                  description:
                    "Get password resets and notifications at this address.",
                  done: state.emailVerified,
                  action: action("/verify-email", "Verify"),
                },
                ...(workspace.mode === "personal" || !canInvite
                  ? []
                  : [
                      {
                        id: "invite",
                        title: "Invite a teammate",
                        description: shared
                          ? "Share files and updates in this workspace."
                          : "Create a shared workspace from the workspace menu, then invite people to it.",
                        done: state.members > 1,
                        action: shared
                          ? action("/app/members", "Invite")
                          : undefined,
                      },
                    ]),
                {
                  id: "two-factor",
                  title: "Turn on two-factor authentication",
                  description:
                    "An authenticator app or a passkey protects your account.",
                  done: state.secondFactor,
                  action: action("/app/settings/security", "Set up"),
                },
                {
                  id: "note",
                  title: "Write your first note",
                  description: "Save an idea and try finding it with Search.",
                  done: state.notes > 0,
                  action: action("/app/notes", "Open Notes"),
                },
              ];
              return (
                <GettingStartedChecklist
                  steps={steps}
                  description="Finish setting up your account."
                />
              );
            }}
          </DataState>

          <AccountGuide />
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <span className="mr-2 text-sm font-medium text-fg-muted">
          Developer resources
        </span>
        <Button asChild variant="ghost">
          <a href="/docs/">
            <BookOpen aria-hidden />
            Read the docs
          </a>
        </Button>
        <Button asChild variant="ghost">
          <a href="/docs/changelog/">
            <FileText aria-hidden />
            Changelog
          </a>
        </Button>
        <Button asChild variant="ghost">
          <a href="/_storybook/" target="_blank" rel="noreferrer">
            <Layers aria-hidden />
            Open Storybook
            <ArrowUpRight aria-hidden />
          </a>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/app/demos">{navIcons.demos}Open demos</Link>
        </Button>
      </footer>
    </section>
  );
}
