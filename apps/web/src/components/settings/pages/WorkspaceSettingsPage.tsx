import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataState,
  EmptyState,
  Field,
  Input,
  SkeletonCard,
  toast,
} from "@cloudflare-starter/ui";
import { Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { NoAccess } from "@/components/shared/spa/NoAccess";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { ProfileImagePicker } from "./ProfileImagePicker";
import { SettingsPage } from "./SettingsPage";

export function WorkspaceSettingsPage() {
  const { active, mode, list } = useWorkspace();
  const loaded = useAsync(
    () =>
      active
        ? trpc.workspace.settings.query({ workspaceId: active.id })
        : Promise.resolve(null),
    active?.id ?? "none"
  );
  const [name, setName] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (loaded.data) setName(loaded.data.name);
    setConfirmName("");
  }, [loaded.data]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to update workspace"
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <SettingsPage title="Workspace settings">
      <DataState
        {...loaded}
        onRetry={loaded.refetch}
        loading={<SkeletonCard />}
        empty={
          <EmptyState
            title="No workspace selected"
            description="Select or create a workspace from the workspace menu."
          />
        }
      >
        {(workspace) =>
          workspace && !workspace.canManage ? (
            // Members can change nothing here: the 403 view names who can.
            <NoAccess reason="Workspace settings are for workspace owners." />
          ) : (
            workspace && (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>Workspace profile</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <ProfileImagePicker
                      key={workspace.id}
                      kind="logo"
                      name={workspace.name}
                      src={workspace.logoUrl ?? undefined}
                      disabled={busy}
                      onUpload={(file) =>
                        run(async () => {
                          const response = await fetch(
                            `/api/workspaces/${encodeURIComponent(workspace.id)}/logo`,
                            {
                              method: "POST",
                              headers: { "content-type": file.type },
                              body: file,
                            }
                          );
                          if (!response.ok) {
                            const error = (await response.json()) as {
                              detail?: string;
                            };
                            throw new Error(
                              error.detail ?? "Unable to upload logo"
                            );
                          }
                          await loaded.refetch();
                          toast.success("Logo updated");
                        })
                      }
                      onRemove={
                        workspace.logoUrl
                          ? () =>
                              run(async () => {
                                await trpc.workspace.removeLogo.mutate({
                                  workspaceId: workspace.id,
                                });
                                await loaded.refetch();
                                toast.success("Logo removed");
                              })
                          : undefined
                      }
                    />
                    <form
                      className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void run(async () => {
                          await trpc.workspace.update.mutate({
                            workspaceId: workspace.id,
                            name,
                          });
                          await list.refetch();
                          await loaded.refetch();
                          toast.success("Workspace saved");
                        });
                      }}
                    >
                      <Field label="Workspace name">
                        <Input
                          value={name}
                          required
                          maxLength={80}
                          onChange={(event) => setName(event.target.value)}
                        />
                      </Field>
                      <Button
                        disabled={busy}
                        icon={<Save aria-hidden />}
                        variant="primary"
                        type="submit"
                        className="max-sm:h-10"
                      >
                        Save workspace
                      </Button>
                    </form>
                  </CardContent>
                </Card>
                {workspace.canDelete &&
                mode === "multi" &&
                workspace.kind === "shared" ? (
                  <Card>
                    <CardHeader>
                      <CardTitle>Delete workspace</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <form
                        className="space-y-4"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void run(async () => {
                            await trpc.workspace.delete.mutate({
                              workspaceId: workspace.id,
                              confirmName,
                            });
                            await list.refetch();
                            window.location.href = "/app/dashboard";
                          });
                        }}
                      >
                        <p className="text-sm text-fg-muted">
                          Permanently deletes this workspace, its files and
                          memberships. This cannot be undone.
                        </p>
                        <Field
                          label="Confirm workspace name"
                          description={`Type ${workspace.name} to confirm.`}
                        >
                          <Input
                            value={confirmName}
                            onChange={(event) =>
                              setConfirmName(event.target.value)
                            }
                            autoComplete="off"
                          />
                        </Field>
                        <Button
                          variant="danger"
                          icon={<Trash2 aria-hidden />}
                          className="max-sm:h-10 max-sm:w-full"
                          disabled={busy || confirmName !== workspace.name}
                          type="submit"
                        >
                          Delete workspace
                        </Button>
                      </form>
                    </CardContent>
                  </Card>
                ) : null}
              </>
            )
          )
        }
      </DataState>
    </SettingsPage>
  );
}
