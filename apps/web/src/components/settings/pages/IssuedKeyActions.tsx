import { Button, IconButton, Tooltip, toast } from "@cloudflare-starter/ui";
import { Copy, Eye, EyeOff } from "lucide-react";
import { useEffect, useRef } from "react";

/** One-time keys stay hidden until the owner explicitly asks to see them. */
export function IssuedKeyActions({
  value,
  revealed,
  onReveal,
  onDone,
  copied,
}: {
  readonly value: string;
  readonly revealed: boolean;
  readonly onReveal: (revealed: boolean) => void;
  readonly onDone: () => void;
  readonly copied: string;
}) {
  const copyButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    copyButton.current?.focus();
  }, []);
  const label = revealed ? "Hide key" : "Show key";
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:[&_button]:h-10">
      <Button
        ref={copyButton}
        variant="primary"
        icon={<Copy aria-hidden />}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast.success(copied);
          } catch {
            toast.error(
              "Clipboard unavailable. Show the key and copy it manually."
            );
          }
        }}
      >
        Copy key
      </Button>
      <Tooltip content={label}>
        <IconButton
          title={undefined}
          label={label}
          variant="secondary"
          className="max-sm:size-10"
          onClick={() => onReveal(!revealed)}
        >
          {revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </IconButton>
      </Tooltip>
      <Button variant="ghost" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
