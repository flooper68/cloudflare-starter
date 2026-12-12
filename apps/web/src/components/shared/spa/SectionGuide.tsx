import { Card, cn } from "@cloudflare-starter/ui";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useId } from "react";

export function SectionGuide({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <Card className="min-w-0 p-0">
      <h2 className="px-5 pt-4 pb-2 text-lg font-semibold tracking-tight text-fg">
        {title}
      </h2>
      <div className="mx-2 mb-2 divide-y divide-line">{children}</div>
    </Card>
  );
}

export function GuideLink({
  to,
  label,
  detail,
  icon,
  tone = "accent",
  reloadDocument,
}: {
  readonly to: string;
  readonly label: string;
  readonly detail: string;
  readonly icon: ReactNode;
  readonly tone?: "accent" | "info" | "warning" | "neutral";
  readonly reloadDocument?: boolean;
}) {
  const detailId = useId();
  return (
    <Link
      aria-label={`Go to ${label}`}
      aria-describedby={detailId}
      to={to}
      className="group flex items-center gap-3 rounded-md px-3 py-3 transition-colors outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-focus"
      reloadDocument={reloadDocument}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4.5",
          {
            accent: "bg-accent-subtle text-accent-text",
            info: "bg-info-subtle text-info",
            warning: "bg-warning-subtle text-warning",
            neutral: "bg-hover text-fg-muted",
          }[tone]
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-fg">{label}</span>
        <span id={detailId} className="block text-sm leading-5 text-fg-muted">
          {detail}
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-fg-subtle transition-colors group-hover:text-accent-text"
      />
    </Link>
  );
}
