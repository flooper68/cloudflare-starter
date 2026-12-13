import {
  Badge,
  Button,
  Card,
  DataState,
  Link as ExternalLink,
  Skeleton,
} from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  Copy,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trackClientEvent } from "@/lib/analytics";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import {
  type Activity,
  type Assistant,
  type Capability,
  clients,
  connectionExample,
  firstAction,
} from "./clients";
import { copyEndpoint, PromptList } from "./Prompts";

interface Approval {
  clientId: string;
  name: string | null;
  host: string | null;
}

export interface AgentData {
  approvals: readonly Approval[];
  endpoint: string;
  capabilities: readonly Capability[];
  activity: readonly Activity[];
  local: boolean;
}

function LocalResult() {
  const { active } = useWorkspace();
  const result = useAsync(
    () => trpc.account.agents.preview.query({ workspaceId: active?.id }),
    active?.id ?? "local-preview"
  );
  return (
    <div aria-live="polite">
      <DataState
        status={result.status}
        data={result.data}
        error={result.error}
        onRetry={result.refetch}
        loading={<Skeleton className="h-16" />}
        empty={<p>The tool returned no notes. Create a note and try again.</p>}
      >
        {(data) => (
          <div className="space-y-2">
            <p className="font-medium">Local tool result</p>
            <ul className="list-inside list-disc">
              {data.items.map((note, index) => (
                <li
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed read-only snapshot with duplicate titles and no record IDs.
                  key={`${note.title}-${index}`}
                  className="[overflow-wrap:anywhere]"
                >
                  {note.title}
                </li>
              ))}
            </ul>
          </div>
        )}
      </DataState>
      <Button asChild variant="link">
        <Link to="/app/notes">
          Open Notes
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </div>
  );
}

function LocalPreview() {
  const [preview, setPreview] = useState(false);
  return (
    <div className="space-y-3 rounded-lg bg-surface p-4 text-sm">
      <h3 className="flex items-center gap-2 font-semibold">
        <FlaskConical aria-hidden className="size-4 text-accent-text" />
        Try a local tool
      </h3>
      <p className="leading-5 text-fg-muted">
        Hosted assistants need a public HTTPS address. Preview a real read of
        this workspace without connecting an external service.
      </p>
      {preview ? (
        <LocalResult />
      ) : (
        <Button onClick={() => setPreview(true)}>List my notes locally</Button>
      )}
    </div>
  );
}

function Instructions({
  assistant,
  endpoint,
}: {
  assistant: Assistant;
  endpoint: string;
}) {
  const example = connectionExample(assistant.name, endpoint);
  return (
    <>
      <div className="space-y-2">
        <p className="text-sm font-medium">Your MCP endpoint</p>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface p-2 pl-3">
          <code className="min-w-0 flex-1 basis-44 select-all text-sm [overflow-wrap:anywhere]">
            {endpoint}
          </code>
          <Button
            icon={<Copy aria-hidden />}
            onClick={() => copyEndpoint(endpoint)}
          >
            Copy MCP URL
          </Button>
        </div>
      </div>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 marker:font-semibold marker:text-accent-text">
        {assistant.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
        <li>
          Sign in with this account. Check the client name and return address,
          then choose Allow.
        </li>
      </ol>
      {example && (
        <pre className="select-all overflow-x-auto rounded-lg bg-surface p-3 text-xs leading-5">
          {example}
        </pre>
      )}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {"open" in assistant && (
          <ExternalLink
            external
            href={assistant.open}
            className="font-semibold"
          >
            Open {assistant.name}
          </ExternalLink>
        )}
        <ExternalLink external href={assistant.guide}>
          Setup reference
        </ExternalLink>
      </div>
    </>
  );
}

type Attempt = {
  assistant: Assistant;
  known: Set<string>;
  since: number;
  target?: string;
};

export function AgentWizard({
  data,
  refresh,
  finish,
}: {
  data: AgentData;
  refresh: () => Promise<void>;
  finish: () => void;
}) {
  const [attempt, setAttempt] = useState<Attempt>();
  const [paused, setPaused] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const connected =
    attempt &&
    data.approvals.find((agent) =>
      attempt.target
        ? agent.clientId === attempt.target
        : !attempt.known.has(agent.clientId)
    );
  const clientId = connected?.clientId;
  const result =
    attempt && clientId && firstAction(data.activity, clientId, attempt.since);
  const step = !attempt ? 1 : connected ? 3 : 2;
  const polling = Boolean(attempt && !result && !paused);
  useEffect(() => {
    trackClientEvent("app.agent_guide_opened");
  }, []);
  useEffect(() => {
    if (!polling) return;
    let pending = false;
    const check = async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        await refresh();
      } finally {
        pending = false;
      }
    };
    const timer = window.setInterval(check, 5000);
    const expiry = window.setTimeout(() => setPaused(true), 600_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      clearTimeout(expiry);
      document.removeEventListener("visibilitychange", check);
    };
  }, [polling, refresh]);
  useEffect(() => {
    if (clientId)
      setAttempt((previous) =>
        previous && !previous.target
          ? { ...previous, target: clientId }
          : previous
      );
  }, [clientId]);
  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);
  return (
    <Card className="space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-medium text-accent-text">
          <span className="flex gap-1" aria-hidden>
            {[1, 2, 3].map((n) => (
              <span
                className={
                  n <= step
                    ? "h-1 w-6 rounded-full bg-accent"
                    : "h-1 w-6 rounded-full bg-line"
                }
                key={n}
              />
            ))}
          </span>
          Step {step} of 3
        </span>
        <Button variant="ghost" onClick={finish}>
          {connected ? "Finish" : "Cancel"}
        </Button>
      </div>
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-xl font-semibold tracking-tight outline-none [overflow-wrap:anywhere]"
      >
        {connected
          ? `${connected.name || connected.host || "Your agent"} is authorized`
          : attempt
            ? `Connect ${attempt.assistant.name}`
            : "Choose your AI assistant"}
      </h2>
      {!attempt ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((assistant) => (
            <Button
              key={assistant.name}
              className="h-auto justify-between gap-2 p-4 text-left"
              onClick={() => {
                setPaused(false);
                setAttempt({
                  assistant,
                  known: new Set(data.approvals.map((a) => a.clientId)),
                  since: data.activity[0]?.at ?? 0,
                });
              }}
            >
              <span className="flex flex-col gap-1">
                {assistant.name}
                <span className="text-xs font-normal text-fg-muted">
                  {assistant.hint}
                </span>
              </span>
              <ArrowRight aria-hidden className="text-accent-text" />
            </Button>
          ))}
        </div>
      ) : connected ? (
        <>
          <p className="text-sm text-fg-muted">
            Paste a prompt into your assistant and return here to verify the
            result.
          </p>
          <PromptList capabilities={data.capabilities} />
        </>
      ) : (
        <Instructions assistant={attempt.assistant} endpoint={data.endpoint} />
      )}
      {!connected && (
        <>
          <p className="flex items-start gap-2 text-sm leading-5 text-fg-muted">
            <ShieldCheck
              className="size-5 shrink-0 text-accent-text"
              aria-hidden
            />
            Your assistant can read and change data within your permissions
            across workspaces. Disconnect it here at any time. Signing out of
            the approving browser also ends access.
          </p>
          {data.local &&
            data.capabilities.some((tool) => tool.name === "list_notes") && (
              <LocalPreview />
            )}
        </>
      )}
      {attempt && (
        <>
          {!connected && data.approvals.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-fg-muted">
                Already connected? Try a prompt with an approved client.
              </p>
              {data.approvals.map((agent) => (
                <Button
                  key={agent.clientId}
                  className="mr-2 max-w-full"
                  onClick={() => {
                    setAttempt({
                      ...attempt,
                      target: agent.clientId,
                      since: data.activity[0]?.at ?? 0,
                    });
                    setPaused(false);
                  }}
                >
                  <span className="truncate">
                    {agent.name || agent.host || "Unnamed agent"}
                  </span>
                </Button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <Button
              variant="ghost"
              icon={<ArrowLeft aria-hidden />}
              onClick={() => setAttempt(undefined)}
            >
              Back
            </Button>
            <div
              role="status"
              className="flex min-w-0 flex-1 basis-52 items-center justify-end gap-2 text-sm text-fg-muted"
            >
              {result ? (
                <>
                  <CircleCheck
                    aria-hidden
                    className="size-5 text-accent-text"
                  />
                  <span>{result.title} succeeded</span>
                </>
              ) : paused ? (
                "Automatic checks paused."
              ) : (
                <>
                  <Badge tone="accent">Checking</Badge>
                  {connected
                    ? "Waiting for a successful tool call…"
                    : "Waiting for authorization…"}
                </>
              )}
            </div>
            {result ? (
              <Button
                variant="primary"
                icon={<Check aria-hidden />}
                onClick={finish}
              >
                View activity
              </Button>
            ) : (
              <Button
                icon={<RefreshCw aria-hidden />}
                onClick={() => {
                  setPaused(false);
                  void refresh();
                }}
              >
                Check now
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
