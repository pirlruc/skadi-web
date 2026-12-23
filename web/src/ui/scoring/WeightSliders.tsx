import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router";

import { ask } from "../../api/client.ts";
import { formatNumber } from "../../format.ts";
import { weightsOf, withWeights, type Scoring } from "../../ranking.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { Fold } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";

interface Props {
  scoring: Scoring;
  weights: readonly number[];
  onChange: (next: number[]) => void;
}

/** Try other weights. The list follows at once, and nothing is stored before saving. */
export function WeightSliders({ scoring, weights, onChange }: Props) {
  const { api } = useServices();
  const id = useTeam().id;
  const save = useAction(() =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/scoring", {
        params: { path: { team_id: id } },
        body: withWeights(scoring, weights),
      }),
    ),
  );
  const saved = weightsOf(scoring);
  const changed = weights.some((weight, index) => weight !== saved[index]);
  return (
    <Fold
      title={
        <>
          <SlidersHorizontal aria-hidden="true" className="size-4" />E se…?
        </>
      }
    >
      <div className="space-y-4 pt-3">
        <p className="text-sm text-soft">
          Muda o peso de cada critério e vê a lista mudar.{" "}
          <Link to={`/equipas/${id}/pontuacao`} className="font-semibold text-link underline">
            Ver as regras
          </Link>
        </p>
        {scoring.criteria.map((rule, index) => (
          <label key={rule.id} className="block space-y-1 text-sm">
            <span className="flex justify-between text-ink">
              <span>{rule.label}</span>
              <span className="font-semibold tabular-nums">
                {formatNumber(weights[index] ?? 0)}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={weights[index] ?? 0}
              onChange={(event) =>
                onChange(
                  weights.map((weight, at) => (at === index ? Number(event.target.value) : weight)),
                )
              }
              className="h-8 w-full"
            />
          </label>
        ))}
        <Failure text={save.error} />
        {changed ? (
          <div className="flex flex-wrap gap-2">
            <Action look="main" busy={save.busy} onClick={() => save.act()}>
              Guardar pesos
            </Action>
            <Action onClick={() => onChange(saved)}>Repor</Action>
          </div>
        ) : null}
      </div>
    </Fold>
  );
}
