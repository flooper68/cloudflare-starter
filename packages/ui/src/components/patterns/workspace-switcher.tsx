import { Check, Plus } from "lucide-react";
import { type FormEvent, type ReactNode, useRef, useState } from "react";

import { Button } from "../button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../dialog";
import { errorMessage } from "../error-state";
import { Field } from "../field";
import { Input } from "../input";
import {
  SidebarMenuItem,
  SidebarMenuLabel,
  SidebarMenuSeparator,
  SidebarWorkspaceSwitcher,
} from "./app-shell";

export interface WorkspaceOption {
  readonly id: string;
  readonly name: string;
  readonly kind: "personal" | "shared";
  /** The user's role there, shown next to the name. */
  readonly role: string;
}

export interface WorkspaceSwitcherProps {
  readonly workspaces: readonly WorkspaceOption[];
  readonly activeId: string;
  /** Called with the chosen workspace's id. Without it, no workspace list is shown. */
  readonly onSwitch?: (workspaceId: string) => void;
  /** Creates a workspace by name; shows "Create workspace" when given. Rejects to show an error. */
  readonly onCreate?: (name: string) => Promise<void>;
  /**
   * The active workspace's own items after the list (Workspace settings, Members):
   * SidebarMenuItem (`asChild` for links), SidebarMenuLabel, SidebarMenuSeparator.
   * Account items (profile, sign out) belong in `ProfileMenu`.
   */
  readonly children?: ReactNode;
}

/**
 * The sidebar's workspace menu: the current workspace's name as the trigger, the
 * workspaces to switch to (the current one checked), "Create workspace" (a small dialog),
 * then the workspace's own items. Without `onSwitch` it is the workspace name with those
 * items only, for apps with one workspace per user or app. Only workspace things go here;
 * the person's account is `ProfileMenu` in the sidebar footer. Lives inside `AppShell`.
 */
export function WorkspaceSwitcher({
  workspaces,
  activeId,
  onSwitch,
  onCreate,
  children,
}: WorkspaceSwitcherProps) {
  const [creating, setCreating] = useState(false);
  // The menu returns focus to its trigger as it closes; not when it opened the dialog.
  const keepFocus = useRef(false);
  const active = workspaces.find((workspace) => workspace.id === activeId);

  return (
    <>
      <SidebarWorkspaceSwitcher
        name={active?.name}
        onCloseAutoFocus={(event) => {
          if (keepFocus.current) event.preventDefault();
          keepFocus.current = false;
        }}
      >
        {/* Nothing to show (no list, no items): no menu at all, never an empty one. */}
        {onSwitch || children ? (
          <>
            {onSwitch ? (
              <>
                <SidebarMenuLabel>Workspaces</SidebarMenuLabel>
                {workspaces.map((workspace) => (
                  <SidebarMenuItem
                    key={workspace.id}
                    icon={
                      workspace.id === activeId ? (
                        <Check aria-hidden />
                      ) : (
                        <span aria-hidden className="size-4" />
                      )
                    }
                    shortcut={
                      <span className="text-xs text-fg-muted">
                        {workspace.kind === "personal"
                          ? "Personal"
                          : workspace.role}
                      </span>
                    }
                    onSelect={() => {
                      if (workspace.id !== activeId) onSwitch(workspace.id);
                    }}
                  >
                    {workspace.name}
                  </SidebarMenuItem>
                ))}
                {onCreate ? (
                  <SidebarMenuItem
                    icon={<Plus aria-hidden />}
                    onSelect={() => {
                      keepFocus.current = true;
                      setCreating(true);
                    }}
                  >
                    Create workspace
                  </SidebarMenuItem>
                ) : null}
                {children ? <SidebarMenuSeparator /> : null}
              </>
            ) : null}
            {children}
          </>
        ) : undefined}
      </SidebarWorkspaceSwitcher>
      {onCreate ? (
        <CreateWorkspaceDialog
          open={creating}
          onOpenChange={setCreating}
          onCreate={onCreate}
        />
      ) : null}
    </>
  );
}

export function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Give the workspace a name");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreate(name.trim());
      setName("");
      onOpenChange(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={(event) => void submit(event)}>
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>
              A shared space for a team's files and members. You will be its
              owner.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Name" error={error}>
              <Input
                value={name}
                maxLength={80}
                placeholder="Acme Robotics"
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
