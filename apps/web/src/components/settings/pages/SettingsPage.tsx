import type { ReactNode } from "react";

/** Every settings panel starts on the same baseline. */
export function SettingsPage({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="space-y-1">
        <h2 className="text-xl/6 font-semibold tracking-tight text-fg">
          {title}
        </h2>
        {description && (
          <p className="text-sm text-fg-muted [overflow-wrap:anywhere]">
            {description}
          </p>
        )}
      </header>
      {children}
    </div>
  );
}
