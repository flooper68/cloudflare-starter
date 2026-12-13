import { RefreshCw, Send } from "lucide-react";
import { Badge } from "../badge";
import { Button, IconButton } from "../button";
import { Card, CardTitle } from "../card";
import { Tooltip } from "../tooltip";

export interface WebhookDeliveriesProps {
  readonly items: readonly {
    readonly id: string;
    readonly event: string;
    readonly eventId: string;
    readonly createdAt: string;
    readonly receiver: string;
    readonly status:
      | "queued"
      | "retrying"
      | "delivered"
      | "failed"
      | "simulated";
    readonly attempts: number;
    readonly httpStatus: number | null;
  }[];
  readonly busy: boolean;
  readonly refresh: () => void;
  readonly onRedeliver: (id: string) => void;
  readonly formatDate: (date: Date) => string;
}
const statusTone = {
  queued: "neutral",
  retrying: "warning",
  delivered: "success",
  failed: "danger",
  simulated: "info",
} as const;

export function WebhookDeliveries({
  items,
  busy,
  refresh,
  onRedeliver,
  formatDate,
}: WebhookDeliveriesProps) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <CardTitle>Recent deliveries</CardTitle>
        <Tooltip content="Refresh deliveries">
          <IconButton
            title={undefined}
            label="Refresh"
            className="max-sm:size-10"
            onClick={refresh}
            disabled={busy}
          >
            <RefreshCw aria-hidden />
          </IconButton>
        </Tooltip>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-fg-muted">
          No deliveries yet. Send a test event or make a change in Notes.
        </p>
      ) : (
        <>
          <p className="text-xs text-fg-muted">
            Only the 50 most recent deliveries appear here. Completed deliveries
            expire after seven days. Redelivery keeps the original event ID.
          </p>
          <ol aria-label="Recent deliveries" className="divide-y divide-line">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-sm font-medium">{item.event}</code>
                    <Badge tone={statusTone[item.status]}>{item.status}</Badge>
                    {item.httpStatus !== null && (
                      <span className="text-xs text-fg-muted">
                        HTTP {item.httpStatus}
                      </span>
                    )}
                  </div>
                  <p className="break-all text-sm text-fg-muted">
                    {item.receiver}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {formatDate(new Date(item.createdAt))} · {item.attempts}{" "}
                    {item.attempts === 1 ? "attempt" : "attempts"}
                  </p>
                  <details className="text-xs text-fg-muted">
                    <summary className="cursor-pointer">Event ID</summary>
                    <code className="break-all select-all">{item.eventId}</code>
                  </details>
                </div>
                {item.status !== "queued" && item.status !== "retrying" && (
                  <Button
                    size="sm"
                    className="max-sm:h-10"
                    icon={<Send aria-hidden />}
                    disabled={busy}
                    onClick={() => onRedeliver(item.id)}
                  >
                    Redeliver
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </Card>
  );
}
