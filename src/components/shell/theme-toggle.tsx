"use client";
import { Moon, Sun } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { api } from "@/lib/client";

export function ThemeToggle() {
  const toggle = () => {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    const theme = dark ? "dark" : "light";
    document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
    api("PATCH", "/api/settings/theme", { theme }).catch(() => {});
  };
  return (
    <IconButton label="Toggle light / dark theme" onClick={toggle}>
      <Sun className="hidden size-4 dark:block" /><Moon className="size-4 dark:hidden" />
    </IconButton>
  );
}
