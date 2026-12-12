import {
  Badge,
  Button,
  Card,
  CardTitle,
  Checkbox,
  DataState,
  EmptyState,
  ErrorState,
  Field,
  Select,
  SelectItem,
  SkeletonCard,
  toast,
  useConfirm,
  WebhookDeliveries,
} from "@cloudflare-starter/ui";
import { Copy, Plus, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { NoAccess } from "@/components/shared/spa/NoAccess";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { useFormatters } from "@/lib/use-formatters";
import { clientCan } from "@/lib/workspace-permissions";

const events = ["note.created", "note.updated"] as const;
type EventName = (typeof events)[number];

export function WebhooksSettingsPage() {
  const { active, list } = useWorkspace();
  const { impersonatedBy } = useAuth();
  if (impersonatedBy)
    return <NoAccess reason="End impersonation to manage webhooks." />;
  if (list.status === "pending" || list.status === "loading")
    return <SkeletonCard />;
  if (list.status === "error")
    return (
      <ErrorState variant="compact" error={list.error} onRetry={list.refetch} />
    );
  if (!active)
    return (
      <EmptyState
        title="No workspace selected"
        description="Select or create a workspace to manage webhooks."
      />
    );
  if (!clientCan(active.role, "webhooks.manage"))
    return (
      <NoAccess reason="Only workspace owners can manage outgoing webhooks." />
    );
  // Discard all state, including a one-time signing key, on a workspace switch.
  return <Webhooks key={active.id} workspaceId={active.id} />;
}

function Webhooks({ workspaceId }: { workspaceId: string }) {
  const { dateTime } = useFormatters();
  const { dialog, confirm } = useConfirm();
  const { data, status, error, refetch } = useAsync(
    () => trpc.webhooks.list.query({ workspaceId }),
    workspaceId
  );
  const [selected, setSelected] = useState<EventName[]>(["note.created"]);
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ url: string; key: string } | null>(
    null
  );
  const [visible, setVisible] = useState(false);
  const pending = data?.deliveries.some(
    (item) => item.status === "queued" || item.status === "retrying"
  );
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => void refetch(), 5000);
    return () => clearInterval(timer);
  }, [pending, refetch]);
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await refetch();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to update webhooks"
      );
    } finally {
      setBusy(false);
    }
  }
  function issue(url: string, key: string | null) {
    setVisible(false);
    if (key) setIssued({ url, key });
  }
  const available =
    data?.receivers.filter(
      (url) => !data.subscriptions.some((row) => row.url === url)
    ) ?? [];
  const url = available.includes(destination) ? destination : available[0];
  function label(receiver: string) {
    return receiver === data?.simulator ? "Simulator" : receiver;
  }
  return (
    <div className="space-y-5">
      {dialog}
      <header className="space-y-1">
        <h2 className="text-xl font-semibold text-fg">Outgoing webhooks</h2>
        <p className="text-sm text-fg-muted">
          Notify a service when notes change. Each signed event includes IDs and
          a timestamp. Note text stays private.
        </p>
        <a
          className="text-sm text-accent-text hover:underline"
          href="/docs/features/webhooks/"
        >
          Set up a receiver
        </a>
      </header>
      {issued && (
        <Card className="space-y-3 border-accent">
          <CardTitle>Save your signing key</CardTitle>
          <p className="break-all text-sm text-fg-muted">
            For {label(issued.url)}. You can only copy this key now.
          </p>
          {visible && (
            <code className="block break-all select-all rounded-md bg-canvas p-2 text-sm">
              {issued.key}
            </code>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Copy />}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(issued.key);
                  toast.success("Signing key copied");
                } catch {
                  setVisible(true);
                  toast.error("Copy the key manually.");
                }
              }}
            >
              Copy key
            </Button>
            <Button variant="ghost" onClick={() => setVisible(!visible)}>
              {visible ? "Hide key" : "Show key"}
            </Button>
            <Button variant="ghost" onClick={() => setIssued(null)}>
              Done
            </Button>
          </div>
        </Card>
      )}
      <DataState
        data={data}
        status={status}
        error={error}
        onRetry={refetch}
        loading={<SkeletonCard />}
        empty={<EmptyState title="No workspace selected" />}
      >
        {({ subscriptions, deliveries, simulator }) => (
          <div className="space-y-5">
            {url && (
              <Card className="space-y-4">
                <CardTitle>New subscription</CardTitle>
                <Field
                  label="Receiver"
                  description={
                    url === simulator
                      ? "The simulator records the delivery without contacting another service."
                      : "This receiver was approved by your deployment operator."
                  }
                >
                  <Select value={url} onValueChange={setDestination}>
                    {available.map((receiver) => (
                      <SelectItem key={receiver} value={receiver}>
                        {label(receiver)}
                      </SelectItem>
                    ))}
                  </Select>
                </Field>
                <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
                  <legend className="mb-2 text-sm font-medium">
                    Send an event when
                  </legend>
                  {events.map((event) => (
                    <Checkbox
                      key={event}
                      checked={selected.includes(event)}
                      label={
                        event === "note.created"
                          ? "A note is created"
                          : "A note is updated"
                      }
                      onCheckedChange={(checked) =>
                        setSelected((current) =>
                          checked === true
                            ? [...current, event]
                            : current.filter((item) => item !== event)
                        )
                      }
                    />
                  ))}
                </fieldset>
                <Button
                  variant="primary"
                  icon={<Plus />}
                  disabled={busy || !selected.length || !!issued}
                  onClick={() =>
                    run(async () => {
                      const result = await trpc.webhooks.create.mutate({
                        workspaceId,
                        url,
                        events: selected,
                      });
                      issue(url, result.secret);
                    })
                  }
                >
                  Add webhook
                </Button>
              </Card>
            )}
            {subscriptions.map((sub) => (
              <Card key={sub.id} className="space-y-3">
                <CardTitle className="break-all">{label(sub.url)}</CardTitle>
                {sub.url === simulator && (
                  <p className="text-sm text-fg-muted">
                    Test delivery here without sending data outside this app.
                  </p>
                )}
                <div className="flex flex-wrap gap-1">
                  {sub.events.map((event) => (
                    <Badge key={event}>{event}</Badge>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={busy}
                    icon={<Send />}
                    onClick={() =>
                      run(async () => {
                        await trpc.webhooks.test.mutate({
                          workspaceId,
                          endpointId: sub.id,
                        });
                        toast.success("Test event queued");
                      })
                    }
                  >
                    Send test
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy || !!issued}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: "Rotate signing key?",
                          description:
                            "The previous key will stop working. Update your receiver with the new key.",
                          confirmLabel: "Rotate key",
                        })
                      ) {
                        await run(async () => {
                          const result = await trpc.webhooks.rotate.mutate({
                            workspaceId,
                            endpointId: sub.id,
                          });
                          issue(sub.url, result.secret);
                        });
                      }
                    }}
                  >
                    Rotate key
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: "Remove webhook?",
                          description:
                            "This deletes the subscription and its delivery history. Pending deliveries will stop.",
                          confirmLabel: "Remove",
                          tone: "danger",
                        })
                      ) {
                        await run(async () => {
                          await trpc.webhooks.remove.mutate({
                            workspaceId,
                            endpointId: sub.id,
                          });
                          if (issued?.url === sub.url) setIssued(null);
                        });
                      }
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </Card>
            ))}
            <WebhookDeliveries
              busy={busy}
              formatDate={dateTime}
              refresh={refetch}
              items={deliveries.map((row) => ({
                ...row,
                receiver: label(
                  subscriptions.find((item) => item.id === row.endpointId)
                    ?.url ?? "Removed"
                ),
              }))}
              onRedeliver={async (deliveryId) => {
                if (
                  await confirm({
                    title: "Redeliver this event?",
                    description: "The receiver may already have processed it.",
                    confirmLabel: "Redeliver",
                  })
                )
                  await run(async () => {
                    await trpc.webhooks.redeliver.mutate({
                      workspaceId,
                      deliveryId,
                    });
                    toast.success("Redelivery queued");
                  });
              }}
            />
          </div>
        )}
      </DataState>
    </div>
  );
}
