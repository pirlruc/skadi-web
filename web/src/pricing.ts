/** The price before signing up. After that, the server keeps the price that counts. */

import type { Schemas } from "./api/client.ts";

type Facts = Schemas["RaceView"]["facts"];
type Window = Schemas["Window"];

/** A price now, and the next one. */
interface Price {
  phase: string;
  cents: number;
  ends: string;
  next: number | null;
}

function centsOf(window: Window, federated: boolean): number {
  if (federated && window.federated_price_cents != null) {
    return window.federated_price_cents;
  }
  return (
    Math.round(Number(window.price_eur) * 100) + (federated ? 0 : (window.insurance_cents ?? 0))
  );
}

function phases(facts: Facts, distanceId: string | null): Window[] {
  const all = facts.enrollment_windows ?? [];
  const own = all.filter((item) => item.race_distance_id === distanceId);
  const shared = all.filter((item) => !item.race_distance_id);
  return [...(own.length > 0 ? own : shared)].sort(
    (a, b) => Date.parse(a.opens_at) - Date.parse(b.opens_at),
  );
}

/** Return the price at a moment, or nothing while no phase is open. */
export function priceNow(
  facts: Facts,
  distanceId: string | null,
  federated: boolean,
  now = Date.now(),
): Price | null {
  const list = phases(facts, distanceId);
  const index = list.findIndex(
    (item) => Date.parse(item.opens_at) <= now && now < Date.parse(item.closes_at),
  );
  const found = list[index];
  if (!found) {
    return null;
  }
  const later = list
    .slice(index + 1)
    .find((item) => Date.parse(item.closes_at) > Date.parse(found.closes_at));
  return {
    phase: found.phase_name ?? "",
    cents: centsOf(found, federated),
    ends: found.closes_at,
    next: later ? centsOf(later, federated) : null,
  };
}

/** Return what the team pays of a price. */
export function teamShare(
  terms: Pick<Schemas["Terms"], "subsidy_kind" | "subsidy_value">,
  cents: number,
): number {
  if (terms.subsidy_kind === "percent") {
    return Math.floor((cents * terms.subsidy_value) / 100);
  }
  return terms.subsidy_kind === "cap" ? Math.min(terms.subsidy_value, cents) : 0;
}
