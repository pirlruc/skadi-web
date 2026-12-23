/** The frame of a page and its sections. */

import { ArrowLeft } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";

import { useTitle } from "./States.tsx";
import { buttonClass, PANEL, TONES, type Tone } from "./styles.ts";

const WIDTHS = { narrow: "max-w-md", normal: "max-w-3xl", wide: "max-w-6xl" } as const;

interface PageProps {
  title: string;
  intro?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
  width?: keyof typeof WIDTHS;
  children: ReactNode;
}

/** A page with one main heading. */
export function Page({ title, intro, back, actions, width = "normal", children }: PageProps) {
  useTitle(title);
  return (
    <main
      id="content"
      tabIndex={-1}
      className={`mx-auto w-full ${WIDTHS[width]} space-y-5 px-4 pt-5 pb-28 outline-none md:pb-12`}
    >
      {back ? (
        <Link to={back.to} className={buttonClass("link")}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-bold tracking-tight break-words text-ink">{title}</h1>
          {intro ? <p className="max-w-prose text-sm text-soft">{intro}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </header>
      {children}
    </main>
  );
}

/** A part of a page with its own heading. */
export function Section({
  title,
  intro,
  actions,
  children,
}: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={`${PANEL} space-y-4 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {actions}
      </div>
      {intro ? <p className="max-w-prose text-sm text-soft">{intro}</p> : null}
      {children}
    </section>
  );
}

/** A panel that starts open only where it does not push the content away. */
export function Fold({ title, children }: { title: ReactNode; children: ReactNode }) {
  const [wide] = useState(() => window.matchMedia("(min-width: 64rem)").matches);
  return (
    <details open={wide} className={`${PANEL} p-4`}>
      <summary className="flex min-h-6 items-center gap-2 text-sm font-semibold text-ink">
        {title}
      </summary>
      {children}
    </details>
  );
}

/** A table that may be wider than the screen. The focus lets a keyboard scroll it. */
export function Wide({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      {children}
    </div>
  );
}

/** A small label with a colour. The text always says what the colour says. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/** Names and values, side by side. */
export function Facts({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  const known = rows.filter(([, value]) => value !== null && value !== undefined && value !== "");
  return known.length > 0 ? (
    <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
      {known.map(([label, value]) => (
        <div key={label} className="flex flex-wrap gap-x-1.5">
          <dt className="text-soft">{label}:</dt>
          <dd className="font-medium break-words text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  ) : null;
}
