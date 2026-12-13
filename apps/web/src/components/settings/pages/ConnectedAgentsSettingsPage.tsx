import { Button, ConnectedAgents, toast } from "@cloudflare-starter/ui";
import { product } from "@cloudflare-starter/ui/product";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/components/shared/spa/auth-context";
import { describeScopes } from "@/lib/oauth-scopes";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { useFormatters } from "@/lib/use-formatters";
import { SettingsPage } from "./SettingsPage";

/** The MCP guide: what connecting an agent means and how to do it. */
const CONNECT_AGENT_DOCS = "/docs/guides/how-to-setup-mcp/#connect-claude";

/** Settings › Connected agents: the OAuth (MCP) clients the person allowed. */
export function ConnectedAgentsSettingsPage() {
  const { impersonatedBy } = useAuth();
  const { dateTime } = useFormatters();
  const agents = useAsync(
    () => trpc.account.agents.list.query(),
    "connected-agents"
  );
  return (
    <SettingsPage title="Connected agents">
      {!impersonatedBy && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" asChild>
            <Link to="/app/agents" search={{ connect: true }}>
              Connect AI agent
            </Link>
          </Button>
          <Button asChild>
            <Link to="/app/agents">View activity</Link>
          </Button>
        </div>
      )}
      <ConnectedAgents
        status={agents.status}
        error={agents.error}
        onRetry={agents.refetch}
        docsHref={product.showcase ? CONNECT_AGENT_DOCS : undefined}
        formatDate={dateTime}
        items={agents.data?.items.map((agent) => ({
          clientId: agent.clientId,
          name: agent.name,
          host: agent.host,
          connectedAt: agent.connectedAt,
          // The consent page's words for the same scopes.
          permissions: describeScopes(agent.scopes.join(" ")),
          session: agent.session
            ? {
                device: agent.session.userAgent,
                current: agent.session.current,
              }
            : null,
        }))}
        onDisconnect={async (clientId) => {
          try {
            await trpc.account.agents.disconnect.mutate({ clientId });
            await agents.refetch();
            toast.success("Agent disconnected");
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : "The agent could not be disconnected"
            );
            throw error;
          }
        }}
      />
    </SettingsPage>
  );
}
