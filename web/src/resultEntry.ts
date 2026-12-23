/** Turn a form or a line of a list into a result for the API. */

import type { Schemas } from "./api/client.ts";
import { parseTime } from "./format.ts";
import type { Line, Match } from "./resultList.ts";

type Entry = Schemas["Entry"];
type Distance = NonNullable<Schemas["RaceView"]["facts"]["distances"]>[number];

/** The distance of a result. */
export type Course = Pick<Entry, "distance_name" | "distance_km" | "elevation_gain_m">;

/** Describe a distance of the race. */
export function courseOf(distance: Distance): Course {
  return {
    distance_name: distance.name,
    distance_km: distance.distance_km,
    elevation_gain_m: distance.elevation_gain_m ?? null,
  };
}

/** Read a time, and say so when it makes no sense. */
export function readTime(text: string, outcome: string): number | null {
  if (outcome !== "finished") {
    return null;
  }
  const seconds = parseTime(text);
  if (!seconds || seconds < 60) {
    throw new Error("Escreve o tempo como 1:23:45 ou 45:10.");
  }
  return seconds;
}

function positions(line: Line): Partial<Entry> {
  return {
    overall_rank: line.overall,
    gender_rank: line.gender,
    category_rank: line.inCategory,
    category: line.category.slice(0, 40),
  };
}

/** Build the row of one athlete. */
export function matchedEntry(
  match: Match,
  course: Course,
  finishers: number | null,
): Schemas["MatchedEntry"] {
  const { line, wanted, certain } = match;
  return {
    ...course,
    ...positions(line),
    outcome: line.outcome,
    seconds: line.seconds,
    finishers,
    user_id: wanted.user_id,
    confirmed: certain,
  };
}
