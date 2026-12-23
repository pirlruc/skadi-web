import { formatNumber } from "../../format.ts";
import { pointsOf, type RankedRace, type Scoring } from "../../ranking.ts";

/** The score of a race, and where its points come from. */
export function Breakdown({
  scoring,
  weights,
  ranked,
}: {
  scoring: Scoring;
  weights: readonly number[];
  ranked: RankedRace;
}) {
  const points = pointsOf(scoring, weights, ranked.score).filter((item) => item.most > 0);
  return (
    <details className="rounded-lg bg-muted px-3 py-2 text-sm">
      <summary className="font-medium text-ink">
        <span className="text-lg font-bold tabular-nums">{formatNumber(ranked.total)}</span> pontos
      </summary>
      <ul className="space-y-2 pt-3">
        {points.map((item) => (
          <li key={item.label} className="space-y-1">
            <p className="flex justify-between gap-3 text-ink">
              <span>
                {item.label}
                {item.unknown ? <span className="text-soft"> (sem dados)</span> : null}
              </span>
              <span className="tabular-nums">
                {formatNumber(item.points)}/{formatNumber(item.most)}
              </span>
            </p>
            <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-strong">
              <span
                className="block h-full rounded-full bg-accent"
                style={{ width: `${(item.points / item.most) * 100}%` }}
              />
            </span>
          </li>
        ))}
        {ranked.score.clash ? (
          <li className="flex justify-between text-danger">
            <span>Perto de outra prova da época</span>
            <span className="tabular-nums">−{formatNumber(scoring.clash_penalty ?? 10)}</span>
          </li>
        ) : null}
      </ul>
    </details>
  );
}
