import { IconButton } from "@cloudflare-starter/ui";
import { Moon, Sun } from "lucide-react";
import { useAppearance } from "./AppearanceProvider";

/** A single action in both signed-in headers. System remains available in Appearance. */
export function ThemeToggle() {
  const { nextTheme, pending, toggleTheme } = useAppearance();
  return (
    <IconButton
      label={`Switch to the ${nextTheme} theme`}
      disabled={pending}
      aria-busy={pending}
      onClick={() => void toggleTheme()}
    >
      {nextTheme === "light" ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </IconButton>
  );
}
