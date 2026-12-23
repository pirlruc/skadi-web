import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { applyTheme, nextTheme, readTheme, saveTheme, type Theme } from "../../theme.ts";

const LOOKS: Record<Theme, { icon: typeof Sun; label: string }> = {
  system: { icon: Monitor, label: "Tema do sistema" },
  light: { icon: Sun, label: "Tema claro" },
  dark: { icon: Moon, label: "Tema escuro" },
};

/** Change between the system, light, and dark theme. */
export function ThemeToggle() {
  const [theme, setTheme] = useState(() => readTheme(window.localStorage));
  useEffect(() => applyTheme(theme, window), [theme]);
  const { icon: Icon, label } = LOOKS[theme];
  const change = () => {
    const next = nextTheme(theme);
    saveTheme(window.localStorage, next);
    setTheme(next);
  };
  return (
    <button
      type="button"
      onClick={change}
      aria-label={`${label}. Mudar de tema`}
      title={label}
      className="inline-flex size-11 items-center justify-center rounded-lg text-soft hover:bg-strong hover:text-ink"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
