import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatNumber } from "../../format.ts";
import { groupBy } from "../../group.ts";
import { count } from "../../labels.ts";
import { EMPTY_DRAFT, pastBody, readDrafts, type Draft } from "../../pastRaces.ts";
import { useAction, useServices } from "../context.tsx";
import { Action } from "../parts/Form.tsx";
import { Badge, Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded, Message } from "../parts/States.tsx";
import { TableInput } from "../parts/TableInput.tsx";
import { useTeam } from "../session.tsx";
import { DraftTable } from "./DraftTable.tsx";

type Past = Schemas["PastRaceView"];

/** The races of past years, which the score uses. */
export function HistoryPage() {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.history(team.id));
  return (
    <Page
      title="Histórico"
      width="wide"
      back={{ to: `/equipas/${team.id}/membros`, label: "Equipa" }}
      intro="As provas onde a equipa já foi contam para a ordem das próximas."
    >
      <Import />
      <Loaded query={query}>
        {(rows) => (
          <>
            <Questions rows={rows.filter((row) => !row.settled)} />
            {rows.length > 0 ? (
              <Years rows={rows} />
            ) : (
              <Empty title="Ainda não há provas de anos anteriores" />
            )}
          </>
        )}
      </Loaded>
    </Page>
  );
}

function Import() {
  const { api } = useServices();
  const team = useTeam();
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const send = useAction(
    (rows: Draft[]) =>
      ask(
        api.POST("/api/v1/teams/{team_id}/history", {
          params: { path: { team_id: team.id } },
          body: { rows: rows.map(pastBody) },
        }),
      ),
    () => setDrafts(null),
  );
  return (
    <Section
      title="Importar"
      intro="Uma linha por prova: ano, prova, número de atletas, distâncias, avaliação de 1 a 5 e notas. Uma prova com o mesmo ano e nome é substituída."
    >
      {drafts ? (
        <DraftTable
          drafts={drafts}
          onChange={setDrafts}
          onSend={() => send.act(drafts)}
          onCancel={() => setDrafts(null)}
          busy={send.busy}
          error={send.error}
        />
      ) : (
        <>
          {send.done ? <Message tone="good">Importação concluída.</Message> : null}
          <TableInput
            accept=".csv,.xlsx,.json,.txt"
            formats="CSV, XLSX ou JSON."
            onTable={(table) => setDrafts(readDrafts(table))}
          />
          <Action look="link" onClick={() => setDrafts([EMPTY_DRAFT])}>
            Escrever à mão
          </Action>
        </>
      )}
    </Section>
  );
}

/** Ask which race of the calendar a past race was, when the name leaves a doubt. */
function Questions({ rows }: { rows: readonly Past[] }) {
  const { api } = useServices();
  const team = useTeam();
  const answer = useAction(({ id, key }: { id: string; key: string | null }) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/history/{past_id}/series", {
        params: { path: { team_id: team.id, past_id: id } },
        body: { series_key: key },
      }),
    ),
  );
  if (rows.length === 0) {
    return null;
  }
  return (
    <Section
      title="Que prova é esta?"
      intro="O nome não chega para ter a certeza. Escolhe a prova do calendário."
    >
      <Failure text={answer.error} />
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li key={row.id} className="space-y-2 py-3" aria-label={`${row.name} ${row.year}`}>
            <p className="font-medium text-ink">
              {row.name} <span className="font-normal text-soft">· {row.year}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {row.suggestions.map((item) => (
                <Action
                  key={item.series_key}
                  busy={answer.busy}
                  onClick={() => answer.act({ id: row.id, key: item.series_key })}
                >
                  {item.name}
                  {item.municipality ? `, ${item.municipality}` : ""}
                </Action>
              ))}
              <Action
                look="link"
                busy={answer.busy}
                onClick={() => answer.act({ id: row.id, key: null })}
              >
                Nenhuma destas
              </Action>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Years({ rows }: { rows: readonly Past[] }) {
  const { api } = useServices();
  const team = useTeam();
  const path = (id: string) => ({ params: { path: { team_id: team.id, past_id: id } } });
  const remove = useAction((id: string) =>
    ask(api.DELETE("/api/v1/teams/{team_id}/history/{past_id}", path(id))),
  );
  return groupBy(rows, (row) => String(row.year)).map(([year, races]) => (
    <Section
      key={year}
      title={year}
      actions={<span className="text-sm text-soft">{count(races.length, "prova", "provas")}</span>}
    >
      <Failure text={remove.error} />
      <ul className="divide-y divide-line">
        {races.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                {row.name}
                {row.series_key ? <Badge tone="good">No calendário</Badge> : null}
              </p>
              <p className="text-soft">{pastSummary(row)}</p>
            </div>
            <Action
              look="link"
              busy={remove.busy}
              confirm={`Apagar ${row.name} de ${row.year}?`}
              label={`Apagar ${row.name} de ${row.year}`}
              onClick={() => remove.act(row.id)}
            >
              Apagar
            </Action>
          </li>
        ))}
      </ul>
    </Section>
  ));
}

function pastSummary(row: Past): string {
  return [
    count(row.athletes, "atleta", "atletas"),
    row.distances,
    row.rating ? `${formatNumber(row.rating)} em 5` : "",
    row.notes,
  ]
    .filter(Boolean)
    .join(" · ");
}
