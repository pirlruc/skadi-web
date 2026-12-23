import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router";

import { today } from "../../format.ts";

const ARROW = "inline-flex size-11 items-center justify-center rounded-lg text-ink hover:bg-strong";

/** Return the year of the address, or this year. */
export function useYear(): number {
  const [search] = useSearchParams();
  const chosen = Number(search.get("ano"));
  return chosen >= 2000 && chosen <= 2100 ? chosen : Number(today().slice(0, 4));
}

/** Go to the year before or after. */
export function YearSwitch() {
  const year = useYear();
  const [, setSearch] = useSearchParams();
  const go = (next: number) =>
    setSearch(
      (before) => {
        const params = new URLSearchParams(before);
        params.set("ano", String(next));
        return params;
      },
      { replace: true },
    );
  return (
    <div role="group" aria-label="Ano" className="flex items-center">
      <button
        type="button"
        aria-label="Ano anterior"
        onClick={() => go(year - 1)}
        className={ARROW}
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      <span aria-live="polite" className="min-w-12 text-center font-semibold text-ink tabular-nums">
        {year}
      </span>
      <button
        type="button"
        aria-label="Ano seguinte"
        onClick={() => go(year + 1)}
        className={ARROW}
      >
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
