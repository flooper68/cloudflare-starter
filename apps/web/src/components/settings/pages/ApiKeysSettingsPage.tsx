import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  DataState,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Select,
  SelectItem,
  SkeletonCard,
  toast,
} from "@cloudflare-starter/ui";
import { Copy, KeyRound, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { NoAccess } from "@/components/shared/spa/NoAccess";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { useFormatters } from "@/lib/use-formatters";
import { clientCan } from "@/lib/workspace-permissions";

export function ApiKeysSettingsPage() {
  const { active, list } = useWorkspace();
  const { impersonatedBy } = useAuth();
  if (list.status === "pending") return <SkeletonCard />;
  if (list.status === "error") {
    return (
      <ErrorState
        title="Couldn't load your workspaces"
        error={list.error}
        onRetry={list.refetch}
      />
    );
  }
  if (!active) {
    return (
      <EmptyState
        title="No workspace selected"
        description="Choose a workspace to manage its API keys."
      />
    );
  }
  if (impersonatedBy || !clientCan(active.role, "apiKeys.manage"))
    return (
      <NoAccess reason="Only workspace owners using their own account can manage API keys." />
    );
  // Remount on switch, discarding the previous workspace's one-time credential.
  return (
    <WorkspaceKeys
      key={active.id}
      workspaceId={active.id}
      workspaceName={active.name}
    />
  );
}

function WorkspaceKeys({
  workspaceId,
  workspaceName,
}: {
  workspaceId: string;
  workspaceName: string;
}) {
  const { dateTime } = useFormatters();
  const keys = useAsync(
    () => trpc.apiKeys.list.query({ workspaceId }),
    workspaceId
  );
  const [name, setName] = useState("");
  const [days, setDays] = useState("30");
  const [scope, setScope] = useState<"notes.read" | "notes.write">(
    "notes.read"
  );
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [issued, setIssued] = useState<{ id: string; token: string } | null>(
    null
  );
  const [asking, setAsking] = useState<{ name: string; id: string } | null>(
    null
  );
  const [error, setError] = useState("");
  const copyButton = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!issued) return;
    copyButton.current?.focus();
    function clear() {
      setIssued(null);
    }
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, [issued]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await keys.refetch();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not update API keys. Try again."
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-fg">API keys</h2>
        <p className="text-sm text-fg-muted">
          Connect a script or MCP client to Notes in{" "}
          <strong className="break-words text-fg">{workspaceName}</strong>. Keys
          act as their creator and cannot delete notes.{" "}
          <a
            className="text-accent-text underline"
            href="/docs/guides/how-to-use-api-keys/"
          >
            View setup guide
          </a>
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
      {issued ? (
        <Card>
          <CardHeader>
            <CardTitle>Save your key now</CardTitle>
            <p className="text-sm text-fg-muted">
              Key ID <code>{issued.id.slice(0, 12)}</code>
            </p>
            <CardDescription>
              This is the only time you can copy it. Save it in your secret
              manager.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="API key">
              <Input
                readOnly
                autoComplete="off"
                type={revealed ? "text" : "password"}
                className="font-mono"
                value={issued.token}
                onFocus={(event) => event.currentTarget.select()}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button
                ref={copyButton}
                variant="primary"
                icon={<Copy />}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(issued.token);
                    toast.success("API key copied");
                  } catch {
                    toast.error(
                      "Clipboard unavailable. Show the key and copy it manually."
                    );
                  }
                }}
              >
                Copy key
              </Button>
              <Button onClick={() => setRevealed(!revealed)}>
                {revealed ? "Hide key" : "Show key"}
              </Button>
              <Button
                onClick={() => {
                  setRevealed(false);
                  setIssued(null);
                  requestAnimationFrame(() => nameField.current?.focus());
                }}
              >
                Done
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>New API key</CardTitle>
            <CardDescription>
              Grant only the access your integration needs. Creating a key
              requires a sign-in within the past 15 minutes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  const key = await trpc.apiKeys.create.mutate({
                    workspaceId,
                    name,
                    scope,
                    days: Number(days),
                  });
                  setRevealed(false);
                  setIssued({ id: key.id, token: key.token });
                  setScope("notes.read");
                  setDays("30");
                  setName("");
                });
              }}
            >
              <Field label="Key name">
                <Input
                  ref={nameField}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Weekly report"
                  maxLength={64}
                  required
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Access">
                  <Select
                    value={scope}
                    onValueChange={(value) =>
                      setScope(
                        value === "notes.write" ? "notes.write" : "notes.read"
                      )
                    }
                  >
                    <SelectItem value="notes.read">Read notes</SelectItem>
                    <SelectItem value="notes.write">
                      Read and write notes
                    </SelectItem>
                  </Select>
                </Field>
                <Field label="Expires in">
                  <Select value={days} onValueChange={setDays}>
                    {[1, 7, 30, 90].map((day) => (
                      <SelectItem key={day} value={String(day)}>
                        {day} {day === 1 ? "day" : "days"}
                      </SelectItem>
                    ))}
                  </Select>
                </Field>
              </div>
              <Button
                variant="primary"
                type="submit"
                icon={<Plus />}
                loading={busy}
                disabled={
                  !name.trim() ||
                  busy ||
                  keys.status !== "success" ||
                  (keys.data?.items.length ?? 0) >= 20
                }
              >
                Create key
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Unexpired keys</CardTitle>
          <CardDescription>
            {keys.data ? `${keys.data.items.length} of 20 keys in use. ` : ""}
            Revoking a key immediately stops new requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataState
            status={keys.status}
            error={keys.error}
            data={keys.data?.items}
            onRetry={keys.refetch}
            loading={<SkeletonCard />}
            empty={
              <EmptyState
                variant="compact"
                icon={<KeyRound />}
                title="No keys yet"
                description="Create a key above to connect your first integration."
              />
            }
          >
            {(items) => (
              <ul aria-label="Unexpired keys" className="divide-y divide-line">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="break-all text-sm text-fg">
                          {item.name}
                        </strong>
                        <code className="text-xs text-fg-muted">
                          {item.id.slice(0, 12)}
                        </code>
                        <Badge>
                          {item.scope === "notes.write"
                            ? "Read and write"
                            : "Read only"}
                        </Badge>
                      </div>
                      <p className="text-xs text-fg-muted">
                        Created {dateTime(new Date(item.createdAt))} · Expires{" "}
                        {dateTime(new Date(item.expiresAt))}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className="self-start"
                      aria-label={`Revoke ${item.name} (${item.id.slice(0, 12)})`}
                      disabled={busy || issued !== null}
                      onClick={() => setAsking(item)}
                    >
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </DataState>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
        title={`Revoke ${asking?.name ?? "key"}?`}
        description={`Any integration using key ${asking?.id.slice(0, 12)} will lose access immediately. This cannot be undone.`}
        tone="danger"
        confirmLabel="Revoke key"
        onConfirm={() => {
          if (asking)
            void run(async () => {
              await trpc.apiKeys.revoke.mutate({ workspaceId, id: asking.id });
              toast.success("API key revoked");
            });
        }}
      />
    </div>
  );
}
