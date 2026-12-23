/** Loading, empty, and failed content. */

import type { UseQueryResult } from "@tanstack/react-query";
import { CircleAlert, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { useSayShown } from "./Live.tsx";

import { buttonClass, PANEL, TONES } from "./styles.ts";

/** Say that content is on its way. */
export function Loading() {
  return (
    <p className="flex items-center justify-center gap-2 p-10 text-sm text-soft">
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />A carregar…
    </p>
  );
}

/** Show the data of a read, or why it is missing. Old data stays while new data loads. */
export function Loaded<T>({
  query,
  children,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) {
    return <>{children(query.data)}</>;
  }
  if (query.error) {
    return (
      <div className={`${PANEL} space-y-3 p-6 text-center`}>
        <ErrorText text={query.error.message} />
        <button type="button" className={buttonClass("quiet")} onClick={() => void query.refetch()}>
          Tentar outra vez
        </button>
      </div>
    );
  }
  return <Loading />;
}

function ErrorText({ text }: { text: string }) {
  const element = useRef<HTMLParagraphElement>(null);
  useSayShown(element, true);
  return (
    <p ref={element} className="text-sm text-ink">
      {text}
    </p>
  );
}

/** Say that a list is empty, and what to do about it. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={`${PANEL} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
      <p className="font-semibold text-ink">{title}</p>
      {children ? <div className="max-w-prose space-y-3 text-sm text-soft">{children}</div> : null}
    </div>
  );
}

const ICONS = { info: Info, warn: TriangleAlert, bad: CircleAlert, good: Info } as const;

/** A short message inside a page. */
export function Message({
  tone = "info",
  children,
}: {
  tone?: keyof typeof ICONS;
  children: ReactNode;
}) {
  const Icon = ICONS[tone];
  const element = useRef<HTMLDivElement>(null);
  // The text goes to a region that was there before it, which a screen reader reads reliably.
  useSayShown(element, tone === "bad");
  return (
    <div ref={element} className={`flex gap-2.5 rounded-lg px-3.5 py-3 text-sm ${TONES[tone]}`}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 space-y-1 break-words">{children}</div>
    </div>
  );
}

/** The error of an action, when there is one. */
export function Failure({ text }: { text: string }) {
  return text ? <Message tone="bad">{text}</Message> : null;
}

/** Set the title of the browser tab. */
export function useTitle(name: string): void {
  useEffect(() => {
    document.title = `${name} · Skadi`;
  }, [name]);
}
