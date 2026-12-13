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
  IconButton,
  Select,
  SelectItem,
  SkeletonCard,
  Tooltip,
  toast,
  useConfirm,
  WebhookDeliveries,
} from "@cloudflare-starter/ui";
import { product } from "@cloudflare-starter/ui/product";
import { Plus, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { NoAccess } from "@/components/shared/spa/NoAccess";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { useFormatters } from "@/lib/use-formatters";
import { clientCan } from "@/lib/workspace-permissions";
import { IssuedKeyActions } from "./IssuedKeyActions";
import { SettingsPage } from "./SettingsPage";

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
  const returnTo = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!issued) return;
    const clear = () => setIssued(null);
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, [issued]);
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
    <SettingsPage
      title="Outgoing webhooks"
      description={
        <>
          Notify a service when notes change. Each signed event includes IDs and
          a timestamp. Note text stays private.{" "}
          {product.showcase && (
            <a
              className="text-accent-text underline"
              href="/docs/features/webhooks/"
            >
              Set up a receiver
            </a>
          )}
        </>
      }
    >
      {dialog}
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
          <IssuedKeyActions
            value={issued.key}
            revealed={visible}
            onReveal={setVisible}
            copied="Signing key copied"
            onDone={() => {
              setIssued(null);
              requestAnimationFrame(() => returnTo.current?.focus());
            }}
          />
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
          <div className="space-y-4">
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
                  icon={<Plus aria-hidden />}
                  className="max-sm:h-10"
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
                <div className="flex flex-wrap items-center gap-2 max-sm:[&_button]:h-10">
                  <Button
                    ref={(element) => {
                      if (issued?.url === sub.url && element)
                        returnTo.current = element;
                    }}
                    disabled={busy}
                    icon={<Send aria-hidden />}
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
                  <Tooltip
                    content={`Remove webhook for ${label(sub.url)}`}
                    className="max-w-72 break-all"
                  >
                    <IconButton
                      label="Remove"
                      title={undefined}
                      className="ml-auto hover:text-danger focus-visible:text-danger max-sm:size-10"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await confirm({
                            title: "Remove webhook?",
                            description: (
                              <span className="break-words">
                                This deletes the subscription to{" "}
                                {label(sub.url)} and its history. Pending
                                deliveries will stop.
                              </span>
                            ),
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
                      <Trash2 aria-hidden />
                    </IconButton>
                  </Tooltip>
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
    </SettingsPage>
  );
}
