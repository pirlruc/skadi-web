import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";

import type { Schemas } from "../../api/client.ts";
import {
  formatCents,
  formatDay,
  formatKm,
  formatMetres,
  formatNumber,
  formatTime,
} from "../../format.ts";
import { groupBy } from "../../group.ts";
import { count, ROAD_DISTANCES } from "../../labels.ts";
import { useServices } from "../context.tsx";
import { Bars } from "../parts/Bars.tsx";
import { Select } from "../parts/Form.tsx";
import { Page, Section } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { choiceClass, PANEL } from "../parts/styles.ts";
import { useParam } from "../parts/useParam.ts";
import { useTeam } from "../session.tsx";
import { HeadToHead } from "./HeadToHead.tsx";

type Athlete = Schemas["AthleteTotals"];
type Best = Schemas["Best"];
type Year = Schemas["YearTotals"];

const ALWAYS = "sempre";

/** What the team ran, alone and together. */
export function StatisticsPage() {
  const { read } = useServices();
  const team = useTeam();
  const [search, setSearch] = useSearchParams();
  const year = search.get("ano") ?? ALWAYS;
  const query = useQuery(read.statistics(team.id, Number(year) || undefined));
  return (
    <Page title="Estatísticas" width="wide">
      <Loaded query={query}>
        {({ athletes, bests, years }) =>
          years.length > 0 || athletes.length > 0 ? (
            <>
              <div className="max-w-60">
                <Select
                  label="Período"
                  value={year}
                  onChange={(event) =>
                    setSearch(event.target.value === ALWAYS ? {} : { ano: event.target.value }, {
                      replace: true,
                    })
                  }
                  options={[
                    [ALWAYS, "Desde sempre"],
                    ...years.map((item) => [String(item.year), String(item.year)] as const),
                  ]}
                />
              </div>
              <Tiles athletes={athletes} />
              <Leaders athletes={athletes} />
              <Bests bests={bests} />
              {athletes.length > 1 ? <HeadToHead athletes={athletes} bests={bests} /> : null}
              <Years years={years} />
            </>
          ) : (
            <Empty title="Ainda não há números">
              <p>Depois de uma prova, escreve o teu resultado na página dela.</p>
            </Empty>
          )
        }
      </Loaded>
    </Page>
  );
}

const podiums = (row: Athlete) => row.overall_podiums + row.gender_podiums + row.category_podiums;
const sum = (rows: readonly Athlete[], read: (row: Athlete) => number) =>
  rows.reduce((total, row) => total + read(row), 0);

function Tiles({ athletes }: { athletes: readonly Athlete[] }) {
  const tiles = [
    ["Quilómetros", formatKm(sum(athletes, (row) => row.km))],
    ["Desnível positivo", formatMetres(sum(athletes, (row) => row.gain_m))],
    ["Chegadas à meta", formatNumber(sum(athletes, (row) => row.finished))],
    ["Pódios", formatNumber(sum(athletes, podiums))],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map(([label, shown]) => (
        <div key={label} className={`${PANEL} p-4`}>
          <dt className="text-sm text-soft">{label}</dt>
          <dd className="text-2xl font-semibold text-ink">{shown}</dd>
        </div>
      ))}
    </dl>
  );
}

const MEASURES = [
  { key: "km", label: "Quilómetros", read: (row: Athlete) => row.km, show: formatKm },
  { key: "gain", label: "Desnível", read: (row: Athlete) => row.gain_m, show: formatMetres },
  { key: "finished", label: "Chegadas", read: (row: Athlete) => row.finished, show: formatNumber },
  { key: "podiums", label: "Pódios", read: podiums, show: formatNumber },
] as const;

function Leaders({ athletes }: { athletes: readonly Athlete[] }) {
  const [key, setKey] = useParam("medida");
  const chosen = MEASURES.find((item) => item.key === key) ?? MEASURES[0];
  const rows = athletes.map((row) => ({
    key: row.user_id,
    name: row.alias,
    value: chosen.read(row),
    text: chosen.show(chosen.read(row)),
  }));
  return (
    <Section title="Por atleta">
      <div role="group" aria-label="O que comparar" className="flex flex-wrap gap-2">
        {MEASURES.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={item === chosen}
            onClick={() => setKey(item === MEASURES[0] ? "" : item.key)}
            className={choiceClass(item === chosen)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {rows.length > 0 ? (
        <Bars
          caption={chosen.label}
          nameLabel="Atleta"
          valueLabel={chosen.label}
          rows={rows.sort((a, b) => b.value - a.value)}
        />
      ) : (
        <p className="text-sm text-soft">Sem resultados neste período.</p>
      )}
    </Section>
  );
}

function Bests({ bests }: { bests: readonly Best[] }) {
  const teamId = useTeam().id;
  if (bests.length === 0) {
    return null;
  }
  const groups = new Map(groupBy(bests, (best) => best.distance));
  return (
    <Section title="Melhores marcas em estrada" intro="Desde sempre, nas distâncias oficiais.">
      <div className="grid gap-5 sm:grid-cols-2">
        {Object.entries(ROAD_DISTANCES).map(([code, name]) => {
          const rows = groups.get(code) ?? [];
          return rows.length > 0 ? (
            <div key={code}>
              <h3 className="text-sm font-semibold text-ink">{name}</h3>
              <ol className="divide-y divide-line text-sm">
                {rows.map((best) => (
                  <li key={best.user_id} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0 text-ink">
                      {best.alias}
                      <Link
                        to={`/equipas/${teamId}/provas/${best.race_id}`}
                        className="block truncate text-xs text-soft underline-offset-4 hover:underline"
                      >
                        {best.race_name}, {formatDay(best.day)}
                      </Link>
                    </span>
                    <span className="font-semibold text-ink tabular-nums">
                      {formatTime(best.seconds)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null;
        })}
      </div>
    </Section>
  );
}

function Years({ years }: { years: readonly Year[] }) {
  const charts = [
    {
      caption: "Provas",
      read: (row: Year) => row.races,
      show: (value: number) => count(value, "prova", "provas"),
    },
    { caption: "Participações", read: (row: Year) => row.starts, show: formatNumber },
    { caption: "Gasto da equipa", read: (row: Year) => row.team_cents, show: formatCents },
  ].filter((chart) => years.some((row) => chart.read(row) !== null));
  return years.length > 0 ? (
    <Section title="Ano a ano">
      <div className="grid gap-6 md:grid-cols-3">
        {charts.map(({ caption, read, show }) => (
          <Bars
            key={caption}
            caption={caption}
            nameLabel="Ano"
            valueLabel={caption}
            rows={years.map((row) => ({
              key: String(row.year),
              name: String(row.year),
              value: read(row) ?? 0,
              text: show(read(row) ?? 0),
            }))}
          />
        ))}
      </div>
    </Section>
  ) : null;
}
