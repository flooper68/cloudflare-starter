import {
  Button,
  DataState,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Skeleton,
  toast,
} from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Copy, Sparkles } from "lucide-react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { useWorkspace } from "@/components/shared/spa/workspace-context";
import { trackClientEvent } from "@/lib/analytics";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { type Capability, type Feature, promptsFor } from "./clients";

export async function copyEndpoint(endpoint: string) {
  try {
    await navigator.clipboard.writeText(endpoint);
    toast.success("MCP URL copied");
    trackClientEvent("app.agent_endpoint_copied");
  } catch {
    toast.error(
      "Clipboard unavailable. Select the URL in AI Agents to copy it."
    );
  }
}

export function PromptList({
  capabilities,
  feature,
}: {
  capabilities: readonly Capability[];
  feature?: Feature;
}) {
  const prompts = promptsFor(capabilities, feature).slice(0, 3);
  if (!prompts.length)
    return (
      <p className="text-sm text-fg-muted">
        No suggestions are available for this workspace.
      </p>
    );
  return (
    <ul className="space-y-2">
      {prompts.map(({ tool, prompt }) => (
        <li
          key={tool}
          className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-raised py-2 pl-3 pr-2 text-sm leading-5"
        >
          <span className="select-text">{prompt}</span>
          <Button
            size="sm"
            className="max-sm:size-10"
            variant="ghost"
            aria-label={`Copy prompt “${prompt}”`}
            icon={<Copy aria-hidden />}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(prompt);
                toast.success("Prompt copied");
              } catch {
                toast.error("Select the text to copy this prompt.");
              }
            }}
          >
            <span className="max-sm:sr-only">Copy</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Suggestions({ feature }: { feature: Feature }) {
  const { active } = useWorkspace();
  const data = useAsync(async () => {
    const [agents, experience] = await Promise.all([
      trpc.account.agents.list.query(),
      trpc.account.agents.experience.query({ workspaceId: active?.id }),
    ]);
    return {
      connected: agents.items.length > 0,
      capabilities: experience.capabilities,
    };
  }, active?.id ?? "");
  return (
    <DataState
      status={data.status}
      data={data.data}
      error={data.error}
      onRetry={data.refetch}
      loading={
        <DialogBody>
          <Skeleton className="h-20" />
        </DialogBody>
      }
      empty={null}
    >
      {({ connected, capabilities }) => (
        <>
          <DialogBody>
            <PromptList feature={feature} capabilities={capabilities} />
          </DialogBody>
          <DialogFooter>
            <Button asChild variant={connected ? "secondary" : "primary"}>
              <Link
                to="/app/agents"
                search={connected ? {} : { connect: true }}
              >
                {connected ? "Manage agents" : "Connect AI agent"}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </DialogFooter>
        </>
      )}
    </DataState>
  );
}

export function TryWithAI({ feature }: { feature: Feature }) {
  const { impersonatedBy } = useAuth();
  if (impersonatedBy) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="max-sm:h-10" icon={<Sparkles aria-hidden />}>
          Try with AI
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Try with AI</DialogTitle>
          <DialogDescription>
            Paste a suggestion into your connected assistant. Copying a prompt
            never sends it.
          </DialogDescription>
        </DialogHeader>
        <Suggestions feature={feature} />
      </DialogContent>
    </Dialog>
  );
}
