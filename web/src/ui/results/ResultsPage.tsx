import { useQuery } from "@tanstack/react-query";

import { ask, type Schemas } from "../../api/client.ts";
import { formatKm, formatPace, formatTime, today } from "../../format.ts";
import { OUTCOMES } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { Badge, Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { useRaceId } from "../race/RacePage.tsx";
import { useMe, useTeam } from "../session.tsx";
import { EntryForm } from "./EntryForm.tsx";
import { ImportResults } from "./ImportResults.tsx";

type Result = Schemas["ResultView"];

/** The results of the team in one race. */
export function ResultsPage() {
  const { read } = useServices();
  const team = useTeam();
  const raceId = useRaceId();
  const race = useQuery(read.race(team.id, raceId));
  const results = useQuery(read.results(team.id, raceId));
  return (
    <Page
      title="Resultados"
      intro={race.data?.facts.name}
      back={{ to: `/equipas/${team.id}/provas/${raceId}`, label: "Prova" }}
    >
      <Loaded query={race}>
        {(found) =>
          found.facts.start_date > today() ? (
            <Empty title="A prova ainda não aconteceu" />
          ) : (
            <Loaded query={results}>{(rows) => <Results race={found} rows={rows} />}</Loaded>
          )
        }
      </Loaded>
    </Page>
  );
}

function Results({ race, rows }: { race: Schemas["RaceView"]; rows: readonly Result[] }) {
  const me = useMe();
  const team = useTeam();
  const doubtful = rows.filter((row) => !row.confirmed && (team.admin || row.user_id === me.id));
  const sure = rows.filter((row) => row.confirmed);
  return (
    <>
      {doubtful.length > 0 ? (
        <Section
          title="Por confirmar"
          intro="Estas linhas parecem ser da equipa, mas o nome não é igual."
        >
          <ul className="divide-y divide-line">
            {doubtful.map((row) => (
              <ResultRow key={row.id} row={row} />
            ))}
          </ul>
        </Section>
      ) : null}
      {sure.length > 0 ? (
        <Section title="Resultados da equipa">
          <ul className="divide-y divide-line">
            {sure.map((row) => (
              <ResultRow key={row.id} row={row} />
            ))}
          </ul>
        </Section>
      ) : (
        <Empty title="Ainda não há resultados" />
      )}
      <EntryForm
        key={rows.find((row) => row.user_id === me.id)?.id}
        race={race}
        own={rows.find((row) => row.user_id === me.id)}
      />
      {team.admin ? <ImportResults race={race} /> : null}
    </>
  );
}

function ranks(row: Result): string {
  const places = [
    row.overall_rank
      ? `${row.overall_rank}.º${row.finishers ? ` de ${row.finishers}` : " da geral"}`
      : "",
    row.gender_rank ? `${row.gender_rank}.º do género` : "",
    row.category_rank
      ? `${row.category_rank}.º ${row.category ? `em ${row.category}` : "do escalão"}`
      : "",
  ];
  return places.filter(Boolean).join(" · ");
}

function ResultRow({ row }: { row: Result }) {
  const mine = useMe().id === row.user_id;
  const admin = useTeam().admin;
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div className="min-w-0 space-y-0.5">
        <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
          {row.alias}
          {row.outcome === "finished" ? null : <Badge tone="warn">{OUTCOMES[row.outcome]}</Badge>}
        </p>
        <p className="text-soft">
          {[row.distance_name, formatKm(row.distance_km), ranks(row)].filter(Boolean).join(" · ")}
        </p>
      </div>
      {row.seconds ? (
        <p className="text-right font-semibold text-ink tabular-nums">
          {formatTime(row.seconds)}
          <span className="block text-xs font-normal text-soft">
            {formatPace(row.seconds / row.distance_km)}
          </span>
        </p>
      ) : null}
      {mine || admin ? <ResultActions row={row} /> : null}
    </li>
  );
}

function ResultActions({ row }: { row: Result }) {
  const { api } = useServices();
  const params = { path: { team_id: useTeam().id, result_id: row.id } };
  const confirm = useAction(() =>
    ask(api.POST("/api/v1/teams/{team_id}/results/{result_id}/confirm", { params })),
  );
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/results/{result_id}", { params })),
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {row.confirmed ? null : (
        <Action
          busy={confirm.busy}
          label={`Confirmar o resultado de ${row.alias}`}
          onClick={() => confirm.act()}
        >
          Está certo
        </Action>
      )}
      <Action
        look="link"
        busy={remove.busy}
        confirm={`Apagar o resultado de ${row.alias}?`}
        label={`Apagar o resultado de ${row.alias}`}
        onClick={() => remove.act()}
      >
        {row.confirmed ? "Apagar" : "Não é"}
      </Action>
      <Failure text={confirm.error || remove.error} />
    </div>
  );
}
