import type { InputHTMLAttributes, ReactNode, Ref } from "react";

import { useHydrating } from "../lib/hydration";
import { controlBase, controlSize } from "../lib/styles";
import { cn } from "../lib/utils";

export interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> {
  readonly size?: keyof typeof controlSize;
  /** Icon or text inside the field, before the value (e.g. a search icon). */
  readonly leading?: ReactNode;
  /** Icon, unit or shortcut inside the field, after the value. */
  readonly trailing?: ReactNode;
  readonly ref?: Ref<HTMLInputElement>;
}

/** Single-line text field. Set aria-invalid for the error style. */
export function Input({
  className,
  size = "md",
  leading,
  trailing,
  ...props
}: InputProps) {
  const hydrating = useHydrating();
  const field = {
    ...props,
    disabled: hydrating || props.disabled,
    "aria-busy": hydrating || props["aria-busy"],
    "data-hydrating": hydrating || undefined,
  };
  if (!leading && !trailing) {
    return (
      <input
        className={cn(
          controlBase,
          controlSize[size],
          props.type === "file" &&
            "h-auto cursor-pointer truncate p-1.5 pr-3 text-fg-muted file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-hover file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-fg hover:file:bg-accent-subtle disabled:file:cursor-not-allowed",
          className
        )}
        {...field}
      />
    );
  }

  return (
    <div className={cn("relative flex items-center", className)}>
      {leading ? (
        <span className="pointer-events-none absolute left-2.5 flex text-fg-subtle [&_svg]:size-4">
          {leading}
        </span>
      ) : null}
      <input
        className={cn(
          controlBase,
          controlSize[size],
          leading && "pl-8",
          trailing && "pr-8"
        )}
        {...field}
      />
      {trailing ? (
        <span className="absolute right-2 flex text-fg-subtle [&_svg]:size-4">
          {trailing}
        </span>
      ) : null}
    </div>
  );
}
