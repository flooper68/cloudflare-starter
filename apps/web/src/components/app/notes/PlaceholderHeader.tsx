import { Badge } from "@cloudflare-starter/ui";
import { product } from "@cloudflare-starter/ui/product";
import type { ReactNode } from "react";

/** Keep the sample status visible without pushing the tools below a second banner. */
export function PlaceholderHeader({
  title,
  description,
  notice,
  actions,
}: {
  readonly title: string;
  readonly description: string;
  /** Optional explanation of how sample data behaves. */
  readonly notice?: string;
  readonly actions?: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold text-fg">{title}</h2>
            {product.showcase && <Badge tone="info">Example</Badge>}
          </div>
          <aside
            aria-label="Placeholder app"
            className="text-sm leading-5 text-fg-muted"
          >
            {description} {notice}
          </aside>
        </div>
        {actions}
      </div>
    </div>
  );
}
