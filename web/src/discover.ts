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
