import {
  Button,
  Card,
  CardContent,
  Field,
  Input,
  Select,
  SelectItem,
  toast,
} from "@cloudflare-starter/ui";
import { Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { useAppearance } from "@/components/shared/spa/AppearanceProvider";
import type { Preferences, Theme } from "@/components/shared/spa/theme-updates";
import { SettingsPage } from "./SettingsPage";

export function AppearanceSettingsPage() {
  const { settings, pending, save } = useAppearance();
  const [draft, setDraft] = useState<Partial<Preferences>>({});
  const [saving, setSaving] = useState(false);
  const [base, setBase] = useState(settings.theme);

  // Header and palette switches should not discard unsaved language or time zone edits.
  if (settings.theme !== base) {
    setBase(settings.theme);
    setDraft(({ theme: _, ...edits }) => edits);
  }
  async function submit() {
    if (pending || saving) return;
    setSaving(true);
    if (await save(draft)) {
      setDraft({});
      toast.success("Preferences saved");
    }
    setSaving(false);
  }
  return (
    <SettingsPage title="Appearance &amp; language">
      <Card>
        <CardContent className="pt-0">
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Field
              label="Theme"
              description="System follows your device’s light or dark setting."
            >
              <Select
                value={draft.theme ?? settings.theme}
                disabled={pending}
                onValueChange={(theme) =>
                  setDraft((current) => ({ ...current, theme: theme as Theme }))
                }
              >
                <SelectItem value="system" icon={<Monitor aria-hidden />}>
                  System
                </SelectItem>
                <SelectItem value="light" icon={<Sun aria-hidden />}>
                  Light
                </SelectItem>
                <SelectItem value="dark" icon={<Moon aria-hidden />}>
                  Dark
                </SelectItem>
              </Select>
            </Field>
            <Field
              label="Time zone"
              description="An IANA time zone, for example Europe/Prague or America/New_York."
            >
              <Input
                required
                disabled={saving}
                value={draft.timezone ?? settings.timezone}
                onChange={(event) => {
                  const timezone = event.target.value;
                  setDraft((current) => ({ ...current, timezone }));
                }}
              />
            </Field>
            <Field
              label="Locale"
              description="Formatting for dates and numbers, for example en, cs-CZ or de-DE."
            >
              <Input
                required
                disabled={saving}
                value={draft.locale ?? settings.locale}
                onChange={(event) => {
                  const locale = event.target.value;
                  setDraft((current) => ({ ...current, locale }));
                }}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              className="max-sm:h-10 max-sm:w-full"
              loading={saving}
              disabled={pending}
            >
              Save preferences
            </Button>
          </form>
        </CardContent>
      </Card>
    </SettingsPage>
  );
}
