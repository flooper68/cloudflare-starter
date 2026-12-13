import {
  Button,
  Card,
  DataState,
  RelativeTime,
  Skeleton,
} from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Bot, Sparkles } from "lucide-react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";

export function AgentBanner() {
  const { impersonatedBy } = useAuth();
  return impersonatedBy ? null : <PersonalAgents />;
}

function PersonalAgents() {
  const state = useAsync(async () => {
    const [agents, experience] = await Promise.all([
      trpc.account.agents.list.query(),
      trpc.account.agents.experience.query(),
    ]);
    return agents.items.map((agent) => ({
      ...agent,
      lastUsed: experience.activity.find(
        (item) => item.clientId === agent.clientId
      )?.at,
    }));
  }, "agent-banner");
  return (
    <DataState
      status={state.status}
      data={state.data}
      error={state.error}
      onRetry={state.refetch}
      loading={<Skeleton className="h-28 rounded-lg" />}
      empty={
        <section
          aria-label="Connect your assistant"
          className="flex flex-wrap items-center gap-4 rounded-xl border border-accent/25 bg-accent-subtle p-5 sm:gap-5"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-raised text-accent-text shadow-raised max-sm:hidden">
            <Sparkles aria-hidden className="size-6" />
          </span>
          <div className="min-w-0 flex-1 basis-64 space-y-1">
            <h2 className="text-lg font-semibold tracking-tight text-fg">
              Use your AI assistant here
            </h2>
            <p className="text-sm leading-5 text-fg-muted">
              Connect Claude, ChatGPT or another assistant to work with your
              data using your existing permissions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg" variant="primary" className="h-10">
              <Link to="/app/agents" search={{ connect: true }}>
                <Bot aria-hidden />
                Connect AI agent
              </Link>
            </Button>
            <Button asChild variant="link" className="h-10">
              <Link to="/app/agents">
                See how it works
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
      }
    >
      {(agents) => (
        <Card className="flex flex-wrap items-center gap-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Bot aria-hidden className="size-5 text-accent-text" />
            AI Agents
          </h2>
          <ul className="flex min-w-0 flex-1 basis-56 flex-wrap gap-x-5 gap-y-2 text-sm">
            {agents.slice(0, 2).map((agent) => (
              <li
                key={agent.clientId}
                className="min-w-0 [overflow-wrap:anywhere]"
              >
                <p className="font-medium">
                  {agent.name || agent.host || "Unnamed agent"}
                </p>
                <span className="text-xs text-fg-muted">
                  {agent.lastUsed ? "Last used " : "Approved "}
                  <RelativeTime
                    date={new Date(agent.lastUsed ?? agent.connectedAt)}
                  />
                </span>
              </li>
            ))}
          </ul>
          <Button asChild>
            <Link to="/app/agents">
              Manage agents
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/app/agents" search={{ connect: true }}>
              Connect another agent
            </Link>
          </Button>
        </Card>
      )}
    </DataState>
  );
}
