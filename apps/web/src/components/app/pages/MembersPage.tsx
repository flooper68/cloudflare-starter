import {
  Card,
  DataState,
  EmptyState,
  InviteDialog,
  MembersTable,
  MembersTableSkeleton,
  toast,
} from "@cloudflare-starter/ui";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { BillingLimitPrompt } from "@/components/app/billing/BillingLimitPrompt";
import { useAuth } from "@/components/shared/spa/auth-context";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { type LimitRefusal, limitRefusalOf } from "@/lib/billing-prompts";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { TryWithAI } from "../agents/Prompts";

/** Placeholder roles, as in packages/features/src/workspaces/domain/permissions.ts. */
const ROLES = [
  { value: "owner", label: "Owner" },
  { value: "member", label: "Member" },
];

function failed(error: unknown) {
  toast.error(error instanceof Error ? error.message : "Something went wrong");
}

/** `/app/members`: the active workspace's members and invitations (single and multi mode). */
export function MembersPage() {
  const { user } = useAuth();
  const { active } = useWorkspace();
  const workspaceId = active?.id ?? "";
  const canManage = active?.role === "owner";
  // No free seat: the invite dialog closes and the upgrade dialog opens.
  const [seatRefusal, setSeatRefusal] = useState<LimitRefusal | null>(null);
  // `?invite=true` (the command palette's "Invite member"): open the dialog, drop the flag.
  const navigate = useNavigate();
  const { invite: requestedInvite } = useSearch({ strict: false });
  const [inviteRequests, setInviteRequests] = useState(0);
  useEffect(() => {
    if (!requestedInvite) return;
    setInviteRequests((count) => count + 1);
    void navigate({ to: "/app/members", search: {}, replace: true });
  }, [requestedInvite, navigate]);

  const data = useAsync(async () => {
    const [members, invitations] = await Promise.all([
      trpc.workspace.members.list.query({ workspaceId }),
      canManage
        ? trpc.workspace.invitations.list.query({ workspaceId })
        : Promise.resolve({ items: [] }),
    ]);
    return { members: members.items, invitations: invitations.items };
  }, `${workspaceId}:${canManage}`);

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast.success(done);
      await data.refetch();
    } catch (error) {
      failed(error);
    }
  }

  return (
    <section className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-72 space-y-1.5">
          <p className="text-sm font-medium text-fg-muted [overflow-wrap:anywhere]">
            {active?.name}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Members
          </h2>
          <p className="max-w-3xl text-sm leading-6 text-fg-muted">
            Everyone here sees this workspace's files. Owners invite people,
            change roles and remove members.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TryWithAI feature="members" />
          {canManage ? (
            <InviteDialog
              key={inviteRequests}
              defaultOpen={inviteRequests > 0}
              roles={ROLES}
              defaultRole="member"
              workspaceName={active?.name}
              onInvite={async ({ email, role }) => {
                let sent: Awaited<
                  ReturnType<typeof trpc.workspace.invitations.create.mutate>
                >;
                try {
                  sent = await trpc.workspace.invitations.create.mutate({
                    workspaceId,
                    email,
                    role: role as "owner" | "member",
                  });
                } catch (error) {
                  const refusal = limitRefusalOf(error);
                  if (!refusal) throw error;
                  setSeatRefusal(refusal);
                  return;
                }
                toast.success(
                  sent.delivered
                    ? `Invitation sent to ${sent.email}`
                    : `Invitation for ${sent.email} created; the link is in the server log`
                );
                await data.refetch();
              }}
            />
          ) : null}
        </div>
      </div>
      {seatRefusal ? (
        <BillingLimitPrompt
          variant="dialog"
          refusal={seatRefusal}
          open
          onOpenChange={(open) => {
            if (!open) setSeatRefusal(null);
          }}
        />
      ) : null}

      <Card className="min-w-0 overflow-hidden p-0">
        <DataState
          status={data.status}
          data={data.data}
          error={data.error}
          onRetry={data.refetch}
          isEmpty={(value) => value.members.length === 0}
          loading={<MembersTableSkeleton />}
          empty={
            <EmptyState
              variant="compact"
              icon={<Users />}
              title="No members"
              description="Invite people to share this workspace."
            />
          }
        >
          {(value) => (
            <MembersTable
              members={value.members}
              invitations={value.invitations}
              roles={ROLES}
              currentUserId={user?.id ?? ""}
              canManage={canManage}
              onChangeRole={(userId, role) =>
                void run(
                  () =>
                    trpc.workspace.members.changeRole.mutate({
                      workspaceId,
                      userId,
                      role: role as "owner" | "member",
                    }),
                  "Role changed"
                )
              }
              onRemove={(userId) =>
                void run(
                  () =>
                    trpc.workspace.members.remove.mutate({
                      workspaceId,
                      userId,
                    }),
                  "Member removed"
                )
              }
              onRevoke={(invitationId) =>
                void run(
                  () =>
                    trpc.workspace.invitations.revoke.mutate({
                      workspaceId,
                      invitationId,
                    }),
                  "Invitation revoked"
                )
              }
            />
          )}
        </DataState>
      </Card>
    </section>
  );
}
