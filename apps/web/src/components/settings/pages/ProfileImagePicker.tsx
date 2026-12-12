import {
  Avatar,
  Button,
  buttonVariants,
  cn,
  Input,
} from "@cloudflare-starter/ui";
import { Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";

/** Uploads immediately. The native picker stays focusable and owns the label. */
export function ProfileImagePicker({
  kind,
  name,
  src,
  disabled,
  onUpload,
  onRemove,
}: {
  kind: "avatar" | "logo";
  name: string;
  src?: string;
  disabled: boolean;
  onUpload: (file: File) => Promise<void>;
  onRemove?: () => Promise<void>;
}) {
  const id = useId();
  const [uploading, setUploading] = useState("");
  const label = kind === "avatar" ? "Upload avatar" : "Upload logo";
  const status = src
    ? onRemove
      ? `Custom ${kind}`
      : "Account image"
    : kind === "avatar"
      ? "No custom avatar"
      : "No logo uploaded";

  return (
    <div className="flex items-start gap-3 border-b border-line pb-4">
      <Avatar
        name={name}
        src={src}
        size="lg"
        shape={kind === "logo" ? "square" : "circle"}
        className="max-sm:mt-1"
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Input
            id={id}
            className="peer sr-only size-px border-0 p-0"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-describedby={`${id}-help ${id}-status`}
            disabled={disabled}
            onChange={async (event) => {
              const file = event.currentTarget.files?.[0];
              if (!file) return;
              // Let someone select the same file again after a failed upload.
              event.currentTarget.value = "";
              setUploading(file.name);
              try {
                await onUpload(file);
              } finally {
                setUploading("");
              }
            }}
          />
          <label
            htmlFor={id}
            className={cn(
              buttonVariants({ variant: "secondary" }),
              "cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-focus peer-focus-visible:ring-offset-2 peer-disabled:pointer-events-none peer-disabled:opacity-50 max-sm:h-10"
            )}
          >
            <Upload aria-hidden />
            {label}
          </label>
          <span
            id={`${id}-status`}
            role="status"
            className="min-w-0 truncate text-sm text-fg-muted"
          >
            {uploading ? `Uploading ${uploading}…` : status}
          </span>
          {onRemove && (
            <Button
              variant="ghost"
              icon={<Trash2 aria-hidden />}
              disabled={disabled}
              className="sm:ml-auto max-sm:h-10"
              onClick={() => void onRemove()}
            >
              {kind === "avatar" ? "Remove avatar" : "Remove logo"}
            </Button>
          )}
        </div>
        <p id={`${id}-help`} className="text-xs text-fg-muted">
          PNG, JPEG or WebP, up to 1 MB. Uploads immediately.
        </p>
      </div>
    </div>
  );
}
