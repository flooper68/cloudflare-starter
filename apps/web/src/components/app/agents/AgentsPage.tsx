import {
  Badge,
  Button,
  Card,
  CardTitle,
  ConnectedAgents,
  DataState,
  EmptyState,
  SkeletonCard,
  toast,
} from "@cloudflare-starter/ui";
import { product } from "@cloudflare-starter/ui/product";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Copy,
  RefreshCw,
} from "lucide-react";
import { useRef } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { describeScopes } from "@/lib/oauth-scopes";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { useFormatters } from "@/lib/use-formatters";
import { type AgentData, AgentWizard } from "./AgentWizard";
import { copyEndpoint, PromptList } from "./Prompts";

export function AgentsPage() {
  const { active } = useWorkspace();
  const { impersonatedBy } = useAuth();
  if (impersonatedBy)
    return (
      <EmptyState
        title="Personal connections"
        description="Stop impersonating to connect an assistant to your own account."
      />
    );
  return <PersonalAgents key={active?.id} workspaceName={active?.name} />;
}

function PersonalAgents({ workspaceName }: { workspaceName?: string }) {
  const { active } = useWorkspace();
  const navigate = useNavigate();
  const { connect } = useSearch({ strict: false });
  const activity = useRef<HTMLHeadingElement>(null);
  const { dateTime } = useFormatters();
  const state = useAsync(async () => {
    const [agents, experience] = await Promise.all([
      trpc.account.agents.list.query(),
      trpc.account.agents.experience.query({ workspaceId: active?.id }),
    ]);
    return { approvals: agents.items, ...experience };
  }, "agent-experience");
  async function finish() {
    await navigate({ to: "/app/agents", search: {}, replace: true });
    requestAnimationFrame(() => activity.current?.focus());
  }
  async function disconnect(clientId: string) {
    try {
      await trpc.account.agents.disconnect.mutate({ clientId });
      await state.refetch();
      toast.success("Agent disconnected");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The agent could not be disconnected"
      );
      throw error;
    }
  }
  return (
    <section className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            AI Agents
          </h1>
          <p className="text-sm leading-6 text-fg-muted">
            Connect an assistant, review its access and see what it has done.
          </p>
        </div>
        {!connect && (
          <Button asChild size="lg" variant="primary" className="h-10">
            <Link to="/app/agents" search={{ connect: true }}>
              <Bot aria-hidden />
              Connect AI agent
            </Link>
          </Button>
        )}
      </header>
      <DataState
        status={state.status}
        data={state.data}
        error={state.error}
        onRetry={state.refetch}
        loading={<SkeletonCard />}
        empty={null}
      >
        {(data) => (
          <>
            {connect ? (
              <AgentWizard
                data={data}
                refresh={state.refetch}
                finish={finish}
              />
            ) : (
              <>
                <Card className="space-y-4 bg-accent-subtle">
                  <h2 className="font-semibold">
                    {data.approvals.length
                      ? "Connect another assistant"
                      : "How it works"}
                  </h2>
                  <ol className="grid gap-3 text-sm sm:grid-cols-3">
                    {[
                      "Choose an assistant and add the MCP URL below.",
                      "Review the request and approve access in your browser.",
                      "Ask your assistant to try a task and check the activity here.",
                    ].map((item, i) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 leading-5"
                      >
                        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-xs font-medium text-accent-fg">
                          {i + 1}
                        </span>
                        {item}
                      </li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-raised p-2 pl-3">
                    <code className="min-w-0 flex-1 basis-44 select-all text-sm [overflow-wrap:anywhere]">
                      {data.endpoint}
                    </code>
                    <Button
                      icon={<Copy aria-hidden />}
                      onClick={() => copyEndpoint(data.endpoint)}
                    >
                      Copy MCP URL
                    </Button>
                  </div>
                  {data.local &&
                    data.capabilities.some(
                      (tool) => tool.name === "list_notes"
                    ) && (
                      <p className="text-sm">
                        Hosted assistants need a public HTTPS address.{" "}
                        <Link
                          className="font-medium text-accent-text underline"
                          to="/app/agents"
                          search={{ connect: true }}
                        >
                          Try the local preview
                        </Link>
                      </p>
                    )}
                </Card>
                {data.approvals.length > 0 && (
                  <PromptList capabilities={data.capabilities} />
                )}
              </>
            )}
            <ConnectedAgents
              status="success"
              formatDate={dateTime}
              onDisconnect={disconnect}
              docsHref={product.showcase ? "/docs/features/agents/" : undefined}
              items={data.approvals.map((agent) => ({
                ...agent,
                permissions: describeScopes(agent.scopes.join(" ")),
                lastUsedAt: data.activity.find(
                  (entry) => entry.clientId === agent.clientId
                )?.at,
                session: agent.session
                  ? {
                      device: agent.session.userAgent,
                      current: agent.session.current,
                    }
                  : null,
              }))}
            />
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  ref={activity}
                  tabIndex={-1}
                  className="flex items-center gap-2 font-semibold outline-none"
                >
                  <Activity className="size-4 text-accent-text" aria-hidden />
                  Recent activity
                </h2>
                <Button
                  icon={<RefreshCw aria-hidden />}
                  size="sm"
                  onClick={() => void state.refetch()}
                >
                  Refresh
                </Button>
              </div>
              {data.activity.length === 0 ? (
                <p className="text-sm text-fg-muted">
                  Successful actions across your workspaces will appear here.
                </p>
              ) : (
                <ActivityList data={data} />
              )}
            </Card>
            <Card className="space-y-3">
              <CardTitle level={2}>What agents can do</CardTitle>
              <p className="text-sm text-fg-muted [overflow-wrap:anywhere]">
                Examples for your account
                {workspaceName ? ` and ${workspaceName}` : ""}. Your role, plan
                and workspace rules apply to each request. Creating API keys and
                deleting your account require your browser.
              </p>
              {["read", "write"].map((kind) => {
                const tools = data.capabilities.filter(
                  (tool) => tool.kind === kind
                );
                return (
                  tools.length > 0 && (
                    <details
                      className="group border-t border-line pt-3"
                      key={kind}
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-focus">
                        {kind === "read" ? "Read information" : "Make changes"}
                        <Badge>{tools.length}</Badge>
                        <ChevronDown
                          className="ml-auto size-4 group-open:rotate-180"
                          aria-hidden
                        />
                      </summary>
                      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                        {tools.map((tool) => (
                          <li
                            className="flex items-center gap-2"
                            key={tool.name}
                          >
                            <Check
                              className="size-4 shrink-0 text-accent-text"
                              aria-hidden
                            />
                            {tool.title}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )
                );
              })}
              {!data.capabilities.length && (
                <p className="text-sm text-fg-muted">No actions available.</p>
              )}
            </Card>
          </>
        )}
      </DataState>
    </section>
  );
}

function ActivityList({ data }: { data: AgentData }) {
  const { dateTime } = useFormatters();
  return (
    <ol
      className="max-h-80 divide-y divide-line overflow-y-auto"
      aria-label="Recent agent actions"
    >
      {data.activity.map(({ clientId, title, at }, index) => {
        const agent = data.approvals.find(
          (entry) => entry.clientId === clientId
        );
        return (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are stateless and audit IDs are private.
            key={`${clientId}-${at}-${index}`}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {agent?.name ||
                agent?.host ||
                (agent ? "Unnamed agent" : "Disconnected agent")}
            </span>
            <ArrowRight aria-hidden className="size-3 text-fg-muted" />
            <span className="font-medium">{title}</span>
            <time
              dateTime={new Date(at).toISOString()}
              className="ml-auto text-xs text-fg-muted"
            >
              {dateTime(new Date(at))}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
