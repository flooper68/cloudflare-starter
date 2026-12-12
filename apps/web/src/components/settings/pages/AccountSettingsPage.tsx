import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataState,
  EmptyState,
  Field,
  Input,
  SkeletonCard,
  toast,
} from "@cloudflare-starter/ui";
import { Mail, Save } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/shared/spa/auth-context";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { trpc } from "@/lib/trpc/client";
import { useAsync } from "@/lib/use-async";
import { ProfileImagePicker } from "./ProfileImagePicker";
import { SettingsPage } from "./SettingsPage";

export function AccountSettingsPage() {
  const { user } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const loaded = useAsync(
    () => trpc.account.settings.get.query(),
    "account-settings"
  );
  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <SettingsPage title="Account settings">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <DataState
            {...loaded}
            onRetry={loaded.refetch}
            loading={<SkeletonCard />}
            empty={
              <EmptyState
                title="Profile unavailable"
                description="Reload this page to try again."
              />
            }
          >
            {(settings) => (
              <ProfileImagePicker
                kind="avatar"
                name={name.trim() || user?.name || "Account"}
                src={settings.avatarUrl ?? user?.image ?? undefined}
                disabled={busy}
                onUpload={(file) =>
                  run(async () => {
                    const response = await fetch("/api/account/avatar", {
                      method: "POST",
                      headers: { "content-type": file.type },
                      body: file,
                    });
                    if (!response.ok) {
                      const error = (await response.json()) as {
                        detail?: string;
                      };
                      throw new Error(error.detail ?? "Unable to upload image");
                    }
                    await loaded.refetch();
                    toast.success("Avatar updated");
                    window.location.reload();
                  })
                }
                onRemove={
                  settings.avatarUrl
                    ? () =>
                        run(async () => {
                          await trpc.account.removeAvatar.mutate();
                          await loaded.refetch();
                          toast.success("Custom avatar removed");
                          // Bootstrap includes the effective image used by the shell.
                          window.location.reload();
                        })
                    : undefined
                }
              />
            )}
          </DataState>
          <form
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const result = await authClient.updateUser({ name });
                if (result.error)
                  throw new Error(authErrorMessage(result.error));
                toast.success("Profile saved");
                window.location.reload();
              });
            }}
          >
            <Field label="Name">
              <Input
                value={name}
                required
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              icon={<Save aria-hidden />}
              className="max-sm:h-10"
              disabled={busy}
            >
              Save profile
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Email address</CardTitle>
          <CardDescription className="[overflow-wrap:anywhere]">
            {user?.email}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const result = await authClient.changeEmail({
                  newEmail: email,
                  callbackURL: "/app/settings/account",
                });
                if (result.error)
                  throw new Error(authErrorMessage(result.error));
                setEmail("");
                toast.success("Check your email to confirm the change");
              });
            }}
          >
            <Field label="New email address">
              <Input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Button
              type="submit"
              icon={<Mail aria-hidden />}
              className="max-sm:h-10"
              disabled={busy}
            >
              Change email
            </Button>
          </form>
          <p className="mt-2 text-xs text-fg-muted">
            Your address changes only after verification.
          </p>
        </CardContent>
      </Card>
    </SettingsPage>
  );
}
