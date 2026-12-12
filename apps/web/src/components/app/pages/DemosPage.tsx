import {
  Button,
  Card,
  CardDescription,
  CardTitle,
} from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Braces, ChevronRight } from "lucide-react";
import { navIcons } from "../nav-icons";
import { appDestinations } from "../navigation";

const demos = [
  {
    to: "/app/upload-demo",
    title: "Upload",
    description:
      "Upload a file through a Worker or directly to R2, then download it from the workspace.",
  },
  {
    to: "/app/queue-demo",
    title: "Queue",
    description: "Queue a greeting for a background worker to process.",
  },
  {
    to: "/app/email-demo",
    title: "Email",
    description: "Send a test message to your signed-in address.",
  },
  {
    to: "/app/container-demo",
    title: "Containers",
    description:
      "Run a Cloudflare Workflow that computes digits of pi in a Cloudflare Container, stores the result in R2 and notifies you, and watch each step.",
  },
] as const;

/**
 * `/app/demos`: the developer demos of the platform's bindings (R2, Queues, Email,
 * Workflows with Containers),
 * moved off the dashboard. They stay in the sidebar's Demos section too.
 */
export function DemosPage() {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-3xl font-semibold tracking-tight text-fg">
          Developer demos
        </h2>
        <p className="text-sm text-fg-muted">
          Try the Cloudflare services connected to this workspace.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {demos.map((demo) => {
          const icon =
            appDestinations.find((item) => item.to === demo.to)?.icon ??
            "demos";
          return (
            <Card key={demo.to} className="flex flex-col gap-3">
              <CardTitle className="flex items-center gap-2.5">
                <span
                  className="grid size-9 place-items-center rounded-lg bg-accent-subtle text-accent-text [&_svg]:size-5"
                  aria-hidden
                >
                  {navIcons[icon]}
                </span>
                {demo.title}
              </CardTitle>
              <CardDescription className="grow">
                {demo.description}
              </CardDescription>
              <Button asChild className="self-start" size="sm">
                <Link to={demo.to}>
                  Open {demo.title.toLowerCase()} demo{" "}
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            </Card>
          );
        })}
      </div>
      <Card className="flex flex-wrap items-center gap-4">
        <Braces aria-hidden className="size-5 text-fg-muted" />
        <div className="min-w-0 flex-1">
          <CardTitle>API hello</CardTitle>
          <CardDescription>
            See the JSON returned by <code>/api/hello</code>.
          </CardDescription>
        </div>
        <Button asChild size="sm" variant="secondary">
          <a href="/api/hello" target="_blank" rel="noreferrer">
            Open API hello <ArrowUpRight aria-hidden />
          </a>
        </Button>
      </Card>
    </section>
  );
}
