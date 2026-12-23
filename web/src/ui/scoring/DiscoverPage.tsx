import { useQuery } from "@tanstack/react-query";
import { ListFilter, Plus } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { discover, monthsOf, readFilters, writeFilters, type Filters } from "../../discover.ts";
import { formatMonth, formatNumber } from "../../format.ts";
import { count, DISTRICTS, options, RACE_TYPES, stageName } from "../../labels.ts";
import { rank, weightsOf, type RankedRace, type Scoring } from "../../ranking.ts";
import { useServices } from "../context.tsx";
import { Input, Select } from "../parts/Form.tsx";
import { Badge, Fold, Page } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { RaceCard } from "../race/RaceCard.tsx";
import { VoteButtons } from "../race/Vote.tsx";
import { useTeam } from "../session.tsx";
import { Breakdown } from "./Breakdown.tsx";
import { WeightSliders } from "./WeightSliders.tsx";

const PAGE = 20;
const SORTS: [string, string][] = [
  ["score", "Pontuação"],
  ["date", "Data"],
  ["near", "Mais perto"],
];

/** Every coming race. Admins rank them, and everybody can vote. */
export function DiscoverPage() {
  const { read } = useServices();
  const team = useTeam();
  const races = useQuery(read.races(team.id));
  const ranking = useQuery(read.ranking(team.id));
  return (
    <Page
      title="Descobrir provas"
      width="wide"
      intro={
        team.admin
          ? "As provas que vêm aí, pela pontuação da equipa."
          : "As provas que vêm aí. Vota nas que gostavas de fazer."
      }
      actions={
        team.admin ? (
          <Link to={`/equipas/${team.id}/provas/nova`} className={buttonClass("quiet")}>
            <Plus aria-hidden="true" className="size-4" />
            Acrescentar prova
          </Link>
        ) : null
      }
    >
      <Loaded query={races}>
        {(cards) => (
          <Loaded query={ranking}>
            {(found) => (
              <Catalog
                key={JSON.stringify(weightsOf(found.scoring))}
                cards={cards}
                ranking={found}
              />
            )}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}

function Catalog({
  cards,
  ranking,
}: {
  cards: Schemas["RaceCard"][];
  ranking: Schemas["Ranking"];
}) {
  const team = useTeam();
  const { scoring, items } = ranking;
  const sort = team.admin ? "score" : "date";
  const [search, setSearch] = useSearchParams();
  const filters = useMemo(() => readFilters(search, sort), [search, sort]);
  const [weights, setWeights] = useState(() => weightsOf(scoring));
  // The sliders stay quick while the list follows.
  const settled = useDeferredValue(weights);
  const ranked = useMemo(() => rank(scoring, settled, items), [scoring, settled, items]);
  const found = useMemo(() => discover(cards, ranked, filters), [cards, ranked, filters]);
  const change = (next: Partial<Filters>) =>
    setSearch((before) => writeFilters(before, { ...filters, ...next }, sort), { replace: true });
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[20rem_1fr]">
      <div className="space-y-4">
        <FilterPanel filters={filters} months={monthsOf(cards)} onChange={change} />
        {team.admin ? (
          <WeightSliders scoring={scoring} weights={weights} onChange={setWeights} />
        ) : null}
      </div>
      <Results
        key={JSON.stringify(filters)}
        races={found}
        ranked={ranked}
        scoring={scoring}
        weights={settled}
      />
    </div>
  );
}

function FilterPanel({
  filters,
  months,
  onChange,
}: {
  filters: Filters;
  months: string[];
  onChange: (next: Partial<Filters>) => void;
}) {
  return (
    <Fold
      title={
        <>
          <ListFilter aria-hidden="true" className="size-4" />
          Filtros
        </>
      }
    >
      <div className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-1">
        <Input
          label="Procurar"
          type="search"
          value={filters.text}
          onChange={(event) => onChange({ text: event.target.value })}
        />
        <Select
          label="Ordenar por"
          value={filters.sort}
          onChange={(event) => onChange({ sort: event.target.value as Filters["sort"] })}
          options={SORTS}
        />
        <Select
          label="Tipo"
          value={filters.type}
          onChange={(event) => onChange({ type: event.target.value })}
          options={[["", "Todos"], ...options(RACE_TYPES)]}
        />
        <Select
          label="Mês"
          value={filters.month}
          onChange={(event) => onChange({ month: event.target.value })}
          options={[
            ["", "Todos"],
            ...months.map((month): [string, string] => [month, formatMonth(month)]),
          ]}
        />
        <Select
          label="Distrito"
          value={filters.district}
          onChange={(event) => onChange({ district: event.target.value })}
          options={[["", "Todos"], ...DISTRICTS.map((name): [string, string] => [name, name])]}
        />
        <Select
          label="Distância à base"
          value={String(filters.near)}
          onChange={(event) => onChange({ near: Number(event.target.value) })}
          options={[
            ["0", "Qualquer"],
            ["30", "Até 30 km"],
            ["60", "Até 60 km"],
            ["120", "Até 120 km"],
            ["250", "Até 250 km"],
          ]}
        />
      </div>
    </Fold>
  );
}

interface ResultsProps {
  races: Schemas["RaceCard"][];
  ranked: ReadonlyMap<string, RankedRace>;
  scoring: Scoring;
  weights: readonly number[];
}

function Results({ races, ranked, ...settings }: ResultsProps) {
  const [shown, setShown] = useState(PAGE);
  if (races.length === 0) {
    return (
      <Empty title="Nenhuma prova com estes filtros">
        Alarga a procura, por exemplo a outro mês ou distrito.
      </Empty>
    );
  }
  return (
    <div className="min-w-0 space-y-3">
      <h2 className="text-sm font-normal text-soft">
        <span role="status">{count(races.length, "prova", "provas")}</span>
      </h2>
      <ul className="space-y-3">
        {races.slice(0, shown).map((race) => (
          <Candidate key={race.id} race={race} ranked={ranked.get(race.id)} {...settings} />
        ))}
      </ul>
      {shown < races.length ? (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className={`${buttonClass("quiet")} w-full`}
        >
          Mostrar mais
        </button>
      ) : null}
    </div>
  );
}

function Candidate({
  race,
  ranked,
  scoring,
  weights,
}: {
  race: Schemas["RaceCard"];
  ranked: RankedRace | undefined;
  scoring: Scoring;
  weights: readonly number[];
}) {
  const km = ranked?.home_km;
  const badges = (
    <>
      {race.custom ? <Badge>Da equipa</Badge> : null}
      {ranked?.stage ? <Badge tone="special">{stageName(ranked.stage)}</Badge> : null}
      {km == null ? null : <Badge>a {formatNumber(Math.round(km))} km</Badge>}
    </>
  );
  return (
    <RaceCard race={race} badges={badges}>
      {ranked ? <Breakdown scoring={scoring} weights={weights} ranked={ranked} /> : null}
      <VoteButtons raceId={race.id} />
    </RaceCard>
  );
}
