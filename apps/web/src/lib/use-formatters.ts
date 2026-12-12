import { useMemo } from "react";
import { useAppearance } from "@/components/shared/spa/AppearanceProvider";

/** Formatting uses the person's saved locale and time zone on every settings screen. */
export function useFormatters() {
  const { settings } = useAppearance();
  const locale = settings.locale;
  const timeZone = settings.timezone;
  return useMemo(
    () => ({
      dateTime: (value: Date) =>
        new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone,
        }).format(value),
      number: (value: number) => new Intl.NumberFormat(locale).format(value),
    }),
    [locale, timeZone]
  );
}
