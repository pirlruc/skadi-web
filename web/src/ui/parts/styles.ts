/** Class lists that several components share. Colours have names in `index.css`. */

export const PANEL = "rounded-xl border border-line bg-surface shadow-xs";
export const CONTROL =
  "min-h-11 w-full rounded-lg border border-edge bg-surface px-3 py-2 text-base text-ink aria-invalid:border-danger sm:text-sm";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60";

export type Look = "main" | "quiet" | "danger" | "link";

const LOOKS: Record<Look, string> = {
  main: `${BUTTON} bg-accent text-on-accent hover:bg-accent-hover`,
  quiet: `${BUTTON} border border-edge bg-surface text-ink hover:bg-strong`,
  danger: `${BUTTON} border border-danger text-danger hover:bg-danger-soft`,
  link: "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link underline-offset-4 hover:underline disabled:opacity-60",
};

/** Return the classes of a button or of a link that looks like one. */
export function buttonClass(look: Look = "main"): string {
  return LOOKS[look];
}

export type Tone = "neutral" | "good" | "info" | "warn" | "bad" | "special";

export const TONES: Record<Tone, string> = {
  neutral: "bg-strong text-ink",
  good: "bg-green-soft text-green-ink",
  info: "bg-sky-soft text-sky-ink",
  warn: "bg-amber-soft text-amber-ink",
  bad: "bg-danger-soft text-danger-ink",
  special: "bg-violet-soft text-violet-ink",
};

/** Return the classes of one option in a group of choices. */
export function choiceClass(active: boolean): string {
  const look = active
    ? "border-accent bg-accent text-on-accent"
    : "border-edge bg-surface text-ink hover:bg-strong";
  return `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium ${look}`;
}
