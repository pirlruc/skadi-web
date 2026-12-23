import { useState } from "react";

import type { Schemas } from "../../api/client.ts";
import { formatKm, formatMetres, formatNumber, formatPace, formatTime } from "../../format.ts";
import { ROAD_DISTANCES } from "../../labels.ts";
import { Select } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";

type Athlete = Schemas["AthleteTotals"];
type Best = Schemas["Best"];

interface Duel {
  label: string;
  values: [number | null, number | null];
  show: (value: number) => string;
  /** A low value is better, such as for a time. */
  low?: boolean;
}

const percent = (value: number) => `${formatNumber(value * 100)} %`;

function duels(a: Athlete, b: Athlete, bests: readonly Best[]): Duel[] {
  const best = (athlete: Athlete, distance: string) =>
    bests.find((item) => item.user_id === athlete.user_id && item.distance === distance)?.seconds ??
    null;
  const both = (read: (row: Athlete) => number | null): [number | null, number | null] => [
    read(a),
    read(b),
  ];
  const times = Object.entries(ROAD_DISTANCES).map(([code, label]): Duel => ({
    label,
    values: both((row) => best(row, code)),
    show: formatTime,
    low: true,
  }));
  return [
    { label: "Quilómetros", values: both((row) => row.km), show: formatKm },
    { label: "Desnível positivo", values: both((row) => row.gain_m), show: formatMetres },
    { label: "Chegadas à meta", values: both((row) => row.finished), show: formatNumber },
    { label: "Pódios na geral", values: both((row) => row.overall_podiums), show: formatNumber },
    { label: "Pódios no escalão", values: both((row) => row.category_podiums), show: formatNumber },
    { label: "Desistências", values: both((row) => row.dnf_rate), show: percent, low: true },
    {
      label: "Ritmo médio em estrada",
      values: both((row) => row.road_pace),
      show: formatPace,
      low: true,
    },
    ...times.filter((duel) => duel.values.some((value) => value !== null)),
  ];
}

/** Say which side is better, or nothing when they are level or one has no value. */
function winner({ values: [a, b], low = false }: Duel): 0 | 1 | null {
  if (a === null || b === null || a === b) {
    return null;
  }
  return a < b === low ? 0 : 1;
}

/** Compare two athletes. */
export function HeadToHead({
  athletes,
  bests,
}: {
  athletes: readonly Athlete[];
  bests: readonly Best[];
}) {
  const [picked, setPicked] = useState<readonly [string, string]>(["", ""]);
  const find = (index: 0 | 1) =>
    athletes.find((row) => row.user_id === picked[index]) ?? athletes[index]!;
  const sides = [find(0), find(1)] as const;
  const names = athletes.map((row) => [row.user_id, row.alias] as const);
  return (
    <Section title="Frente a frente">
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="Atleta"
          value={sides[0].user_id}
          onChange={(event) => setPicked([event.target.value, sides[1].user_id])}
          options={names}
        />
        <Select
          label="Contra"
          value={sides[1].user_id}
          onChange={(event) => setPicked([sides[0].user_id, event.target.value])}
          options={names}
        />
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs text-soft">
          <tr>
            <th scope="col" className="py-1 text-left font-medium">
              O quê
            </th>
            {sides.map((side, index) => (
              <th key={index} scope="col" className="py-1 pl-3 text-right font-medium">
                {side.alias}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {duels(...sides, bests).map((duel) => (
            <tr key={duel.label}>
              <th scope="row" className="py-2 text-left font-normal text-soft">
                {duel.label}
              </th>
              {duel.values.map((value, index) => (
                <Cell
                  key={index}
                  text={value === null ? "—" : duel.show(value)}
                  best={winner(duel) === index}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function Cell({ text, best }: { text: string; best: boolean }) {
  return (
    <td className={`py-2 pl-3 text-right text-ink tabular-nums ${best ? "font-bold" : ""}`}>
      {best ? <span aria-hidden="true">✓ </span> : null}
      {text}
      {best ? <span className="sr-only"> (melhor)</span> : null}
    </td>
  );
}
