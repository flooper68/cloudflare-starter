import {
  Button,
  CreateWorkspaceDialog,
  DataState,
  GettingStartedChecklist,
  GettingStartedChecklistSkeleton,
  toast,
} from "@cloudflare-starter/ui";
import { product } from "@cloudflare-starter/ui/product";
import { Link, useNavigate } from "@tanstack/react-router";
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
import { useEffect, useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { GuideLink, SectionGuide } from "@/components/shared/spa/SectionGuide";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trackClientEvent } from "@/lib/analytics";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { clientCan } from "@/lib/workspace-permissions";
import { AgentBanner } from "../AgentBanner";
import { navIcons } from "../nav-icons";
import { visibleDestinations } from "../navigation";
import {
  type OnboardingId,
  type OnboardingState,
  onboardingSteps,
} from "../onboarding";
import { useNavContext } from "../use-nav-context";

function useChecklist(
  workspaceId: string,
  shared: boolean,
  canInvite: boolean,
  canWrite: boolean
) {
  return useAsync(async () => {
    const [security, agents, flags, members] = await Promise.all([
      trpc.account.security.status.query(),
      trpc.account.agents.list.query(),
      trpc.account.onboarding.get.query(),
      shared && canInvite
        ? trpc.workspace.members.list.query({ workspaceId })
        : Promise.resolve({ items: [] }),
    ]);
    return {
      emailVerified: security.emailVerified,
      canVerify: security.hasPassword,
      canEnroll: security.settings.mode !== "off",
      passkeys: security.settings.passkeys,
      enrolled: security.enrolled,
      hasPasskey: security.passkeys.length > 0,
      required: !!security.required,
      connected: agents.items.length > 0,
      flags,
      shared,
      canInvite,
      canWrite,
      members: members.items.length,
    };
  }, ["checklist", workspaceId, shared, canInvite, canWrite].join(":"));
}

type Preference = Parameters<
  typeof trpc.account.onboarding.update.mutate
>[0]["flag"];

function Progress({
  state,
  reload,
}: {
  state: OnboardingState;
  reload: () => Promise<void>;
}) {
  const { create, active } = useWorkspace();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const steps = onboardingSteps(state);
  const visible = steps.filter(
    (step) => step.done || !step.optional || !state.flags["skip-" + step.id]
  );
  const finished = steps.every((step) => step.done);

  useEffect(() => {
    async function once(flag: Preference, send: () => void) {
      if (state.flags[flag]) return;
      try {
        if (
          (await trpc.account.onboarding.update.mutate({ flag, value: true }))
            .changed
        )
          send();
      } catch {
        /* Telemetry is best effort. */
      }
    }
    void once("started", () => trackClientEvent("onboarding.started"));
    const current = onboardingSteps(state);
    for (const step of current) {
      if (step.done)
        void once(("seen-" + step.id) as Preference, () =>
          trackClientEvent("onboarding.step_completed", { step: step.id })
        );
    }
    if (current.every((step) => step.done))
      void once("completed", () => trackClientEvent("onboarding.completed"));
  }, [state]);

  async function change(flag: Preference, value: boolean, step?: OnboardingId) {
    setSaving(true);
    try {
      await trpc.account.onboarding.update.mutate({ flag, value });
      if (value && step) trackClientEvent("onboarding.step_skipped", { step });
      if (flag === "dismissed" && value)
        trackClientEvent("onboarding.dismissed");
      await reload();
    } catch {
      toast.error("Couldn’t save your checklist. Please try again.");
    } finally {
      setSaving(false);
    }
  }
  function action(id: OnboardingId) {
    switch (id) {
      case "agent":
        return (
          <Link to="/app/agents" search={{ connect: true }}>
            Get connected
            <ArrowRight aria-hidden />
          </Link>
        );
      case "verify-email":
        return (
          <a href="/verify-email">
            Verify
            <ArrowUpRight aria-hidden />
          </a>
        );
      case "note":
        return (
          <Link to="/app/notes" search={{ new: true }}>
            Open Notes
            <ArrowRight aria-hidden />
          </Link>
        );
      case "invite":
        return state.shared ? (
          <Link to="/app/members" search={{ invite: true }}>
            Invite
            <ArrowRight aria-hidden />
          </Link>
        ) : (
          <button type="button" onClick={() => setCreating(true)}>
            Create workspace
          </button>
        );
      case "two-factor":
        return (
          <Link to="/app/settings/security">
            Set up
            <ArrowRight aria-hidden />
          </Link>
        );
    }
  }
  return (
    <>
      {(state.flags.dismissed || finished) && state.canWrite && active && (
        <RecentNotes key={active.id} workspaceId={active.id} />
      )}
      {state.flags.dismissed ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={saving}
          onClick={() => void change("dismissed", false)}
        >
          Show checklist
        </Button>
      ) : (
        <div className="space-y-2">
          {visible.length > 0 && (
            <GettingStartedChecklist
              steps={visible.map((step) => ({
                id: step.id,
                title: step.title,
                description: step.detail,
                done: step.done,
                action: (
                  <div className="flex flex-wrap items-center gap-1">
                    <Button asChild size="sm">
                      {action(step.id)}
                    </Button>
                    {step.optional && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={saving}
                        aria-label={"Skip " + step.title}
                        onClick={() =>
                          void change(
                            ("skip-" + step.id) as Preference,
                            true,
                            step.id
                          )
                        }
                      >
                        Skip
                      </Button>
                    )}
                  </div>
                ),
              }))}
              description={
                finished ? "You’re all set." : "Finish setting up your account."
              }
            />
          )}
          <div className="flex flex-wrap items-center justify-end gap-1">
            {steps
              .filter((step) => !visible.includes(step))
              .map((step) => (
                <Button
                  variant="ghost"
                  key={step.id}
                  size="sm"
                  disabled={saving}
                  onClick={() =>
                    void change(("skip-" + step.id) as Preference, false)
                  }
                >
                  Restore · {step.title}
                </Button>
              ))}
            <Button
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => void change("dismissed", true)}
            >
              Dismiss checklist
            </Button>
          </div>
        </div>
      )}
      <CreateWorkspaceDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={async (name) => {
          await create(name);
          await navigate({ to: "/app/members", search: { invite: true } });
        }}
      />
    </>
  );
}

function RecentNotes({ workspaceId }: { workspaceId: string }) {
  const recent = useAsync(
    () => trpc.notes.list.query({ workspaceId, limit: 4 }),
    workspaceId
  );
  return (
    <SectionGuide title="Recently updated">
      <DataState
        status={recent.status}
        data={recent.data}
        error={recent.error}
        onRetry={recent.refetch}
        loading={<GettingStartedChecklistSkeleton rows={2} />}
        isEmpty={(page) => page.items.length === 0}
        empty={
          <p className="px-3 py-4 text-sm text-fg-muted">
            Your recent notes will appear here.
          </p>
        }
      >
        {(page) =>
          page.items.map((note) => (
            <Link
              className="flex items-center gap-3 rounded-md px-3 py-4 text-sm hover:bg-hover"
              key={note.id}
              to="/app/notes/$noteId"
              params={{ noteId: note.id }}
            >
              <FileText aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{note.title}</span>
              <ArrowRight aria-hidden className="ml-auto size-4 shrink-0" />
            </Link>
          ))
        }
      </DataState>
    </SectionGuide>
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
      "agents",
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
  const { user, workspace, impersonatedBy } = useAuth();
  const { active } = useWorkspace();
  const shared = workspace.mode !== "personal" && active?.kind === "shared";
  const canInvite =
    workspace.mode !== "personal" &&
    clientCan(active?.role, "invitations.manage");
  const checklist = useChecklist(
    active?.id ?? "",
    shared,
    canInvite,
    clientCan(active?.role, "notes.write")
  );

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
      <AgentBanner />
      <div className="grid items-start gap-5 lg:grid-cols-[1.14fr_1fr]">
        <WorkspaceGuide />
        <div className="min-w-0 space-y-5">
          {!impersonatedBy && active && (
            <DataState
              status={checklist.status}
              data={checklist.data}
              error={checklist.error}
              onRetry={checklist.refetch}
              isEmpty={() => false}
              loading={<GettingStartedChecklistSkeleton rows={5} />}
              empty={null}
            >
              {(state) => <Progress state={state} reload={checklist.refetch} />}
            </DataState>
          )}
          <AccountGuide />
        </div>
      </div>
      {product.showcase && <DeveloperResources />}
    </section>
  );
}
function DeveloperResources() {
  return (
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
  );
}
