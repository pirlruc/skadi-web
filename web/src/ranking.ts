/** Rank races with other weights, without asking the server again. */

import type { Schemas } from "./api/client.ts";

export type Scoring = Schemas["Scoring"];
export type Criterion = Scoring["criteria"][number];
type Score = Schemas["Score"];
type Ranked = Schemas["Ranked"];

/** The points that one criterion gives, out of the points it can give. */
interface Points {
  label: string;
  points: number;
  most: number;
  /** The facts are missing, so the score is the one for unknown facts. */
  unknown: boolean;
}

function scale(scoring: Scoring, weights: readonly number[]): number {
  const whole = weights.reduce((sum, weight) => sum + weight, 0);
  return scoring.normalize !== false && whole > 0 ? 100 / whole : 1;
}

/** Return the points of each criterion. */
export function pointsOf(scoring: Scoring, weights: readonly number[], score: Score): Points[] {
  const factor = scale(scoring, weights);
  return scoring.criteria.map((rule, index) => ({
    label: rule.label,
    points: (weights[index] ?? 0) * (score.parts[index] ?? 0) * factor,
    most: (weights[index] ?? 0) * factor,
    unknown: score.unknown.includes(index),
  }));
}

/** Return the total as the server calculates it. */
export function totalOf(scoring: Scoring, weights: readonly number[], score: Score): number {
  const points = pointsOf(scoring, weights, score).reduce((sum, item) => sum + item.points, 0);
  const penalty = score.clash ? (scoring.clash_penalty ?? 10) : 0;
  return Math.round(Math.max(points - penalty, 0) * 10) / 10;
}

/** Return the weights of the settings. */
export function weightsOf(scoring: Scoring): number[] {
  return scoring.criteria.map((rule) => rule.weight);
}

/** Put new weights into the settings. */
export function withWeights(scoring: Scoring, weights: readonly number[]): Scoring {
  return {
    ...scoring,
    criteria: scoring.criteria.map((rule, index) => ({
      ...rule,
      weight: weights[index] ?? rule.weight,
    })),
  };
}

/** A race with its total for some weights. */
export interface RankedRace extends Ranked {
  total: number;
}

/** Find the total of each race. */
export function rank(
  scoring: Scoring,
  weights: readonly number[],
  items: readonly Ranked[],
): Map<string, RankedRace> {
  return new Map(
    items.map((item) => [item.race_id, { ...item, total: totalOf(scoring, weights, item.score) }]),
  );
}
