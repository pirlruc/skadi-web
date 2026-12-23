/** Filter and sort the races that a team could choose. */

import type { Schemas } from "./api/client.ts";
import { fold } from "./names.ts";
import type { RankedRace } from "./ranking.ts";

type Card = Schemas["RaceCard"];

export interface Filters {
  text: string;
  type: string;
  district: string;
  /** Kilometres from the home of the team. Zero means any. */
  near: number;
  month: string;
  sort: "score" | "date" | "near";
}

export const NO_FILTERS: Filters = {
  text: "",
  type: "",
  district: "",
  near: 0,
  month: "",
  sort: "date",
};

const KEYS = {
  text: "q",
  type: "tipo",
  district: "distrito",
  near: "perto",
  month: "mes",
  sort: "ordem",
} as const;
const SORTS: readonly Filters["sort"][] = ["score", "date", "near"];

const MONTH = /^\d{4}-\d{2}$/;

function positive(text: string | null): number {
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Read the filters of the address. A value that is not valid counts as no filter. */
export function readFilters(params: URLSearchParams, sort: Filters["sort"]): Filters {
  const get = (key: keyof typeof KEYS) => params.get(KEYS[key]) ?? "";
  return {
    text: get("text"),
    type: get("type"),
    district: get("district"),
    near: positive(params.get(KEYS.near)),
    month: MONTH.test(get("month")) ? get("month") : "",
    sort: SORTS.find((item) => item === get("sort")) ?? sort,
  };
}

/** Write the filters to the address. What equals the default stays out. */
export function writeFilters(before: URLSearchParams, filters: Filters, sort: Filters["sort"]) {
  const params = new URLSearchParams(before);
  const values: Record<keyof Filters, string> = {
    text: filters.text,
    type: filters.type,
    district: filters.district,
    near: filters.near > 0 ? String(filters.near) : "",
    month: filters.month,
    sort: filters.sort === sort ? "" : filters.sort,
  };
  for (const key of Object.keys(KEYS) as (keyof Filters)[]) {
    if (values[key]) {
      params.set(KEYS[key], values[key]);
    } else {
      params.delete(KEYS[key]);
    }
  }
  return params;
}

type Test = (race: Card, ranked: RankedRace | undefined) => boolean;

function tests({ text, type, district, near, month }: Filters): Test[] {
  const words = fold(text).split(" ").filter(Boolean);
  return [
    (race) => {
      const name = fold(`${race.name} ${race.municipality}`);
      return words.every((word) => name.includes(word));
    },
    (race) => !type || race.event_type === type,
    (race) => !district || race.district === district,
    (race) => !month || race.start_date.startsWith(month),
    (_race, ranked) => near === 0 || (ranked?.home_km ?? Number.POSITIVE_INFINITY) <= near,
  ];
}

/** Return the races that pass every filter, in the chosen order. */
export function discover(
  races: readonly Card[],
  ranked: ReadonlyMap<string, RankedRace>,
  filters: Filters,
): Card[] {
  const passes = tests(filters);
  const far = (race: Card) => ranked.get(race.id)?.home_km ?? Number.POSITIVE_INFINITY;
  const orders = {
    date: (a: Card, b: Card) => a.start_date.localeCompare(b.start_date),
    score: (a: Card, b: Card) => (ranked.get(b.id)?.total ?? 0) - (ranked.get(a.id)?.total ?? 0),
    near: (a: Card, b: Card) => Math.sign(far(a) - far(b) || 0),
  };
  const found = races.filter((race) => passes.every((pass) => pass(race, ranked.get(race.id))));
  return found.sort((a, b) => orders[filters.sort](a, b) || orders.date(a, b));
}

/** List the months of the races, in order. */
export function monthsOf(races: readonly Card[]): string[] {
  return [...new Set(races.map((race) => race.start_date.slice(0, 7)))].sort();
}
