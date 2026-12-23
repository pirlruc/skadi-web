import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import type { FieldName } from "../../crypto/vault.ts";
import { formatMoment, formatRaceDay } from "../../format.ts";
import type { OpenVault } from "../../vault/content.ts";
import { fieldLabel } from "../../vault/fields.ts";
import { answerExpiry } from "../../vault/share.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Select, value } from "../parts/Form.tsx";
import { Badge, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { useMe } from "../session.tsx";
import { VaultGate } from "./Gate.tsx";
import { useShare } from "./ShareForm.tsx";

/** The name and day of a race, with a link to its page. */
export function RaceLink({ teamId, raceId }: { teamId: string; raceId: string }) {
  const { read } = useServices();
  const race = useQuery(read.race(teamId, raceId)).data;
  return (
    <Link
      to={`/equipas/${teamId}/provas/${raceId}`}
      className="font-semibold text-ink underline-offset-4 hover:underline"
    >
      {race ? `${race.facts.name}, ${formatRaceDay(race.facts.start_date)}` : "Prova"}
    </Link>
  );
}

/** Open questions and everything that is shared now. */
export function Shares() {
  const { read } = useServices();
  const questions = useQuery(read.questions());
  const envelopes = useQuery(read.envelopes());
  return (
    <>
      <Loaded query={questions}>
        {(rows) =>
          rows.length > 0 ? (
            <VaultGate>
              {(open) => rows.map((row) => <Question key={row.id} open={open} question={row} />)}
            </VaultGate>
          ) : null
        }
      </Loaded>
      <Loaded query={envelopes}>
        {(rows) =>
          rows.length > 0 ? (
            <Section
              title="Partilhado agora"
              intro="Cada partilha é apagada quando a inscrição fica feita, quando o prazo acaba, ou quando a retiras."
            >
              <ul className="divide-y divide-line">
                {rows.map((row) => (
                  <Shared key={row.id} row={row} />
                ))}
              </ul>
            </Section>
          ) : (
            <Empty title="Não estás a partilhar dados">
              As partilhas aparecem aqui quando respondes a um pedido ou te inscreves numa prova.
            </Empty>
          )
        }
      </Loaded>
    </>
  );
}

function useTeamName(id: string): string {
  return useMe().teams.find((team) => team.id === id)?.name ?? "Equipa";
}

function Question({ open, question }: { open: OpenVault; question: Schemas["QuestionView"] }) {
  const { api } = useServices();
  const team = useTeamName(question.team_id);
  const share = useShare(open, question.team_id, question.fields as FieldName[]);
  const answer = useAction((form: FormData) =>
    share.send({
      raceId: question.race_id,
      distanceId: question.distance_id,
      expires: answerExpiry(Number(value(form, "hours"))),
    }),
  );
  const refuse = useAction(() =>
    ask(
      api.DELETE("/api/v1/me/questions/{question_id}", {
        params: { path: { question_id: question.id } },
      }),
    ),
  );
  return (
    <Section
      title={`Pedido da equipa ${team}`}
      intro={
        <>
          Para te inscrever em <RaceLink teamId={question.team_id} raceId={question.race_id} />.
          Responde até {formatMoment(question.expires_at)}.
        </>
      }
    >
      <Failure text={refuse.error} />
      <Form
        onSubmit={answer.act}
        submit="Partilhar estes campos"
        busy={answer.busy || !share.ready}
        error={answer.error}
        extra={
          <Action look="danger" busy={refuse.busy} onClick={() => refuse.act()}>
            Recusar
          </Action>
        }
      >
        {share.form}
        <Select
          label="Durante quanto tempo"
          name="hours"
          defaultValue="48"
          options={[
            ["24", "24 horas"],
            ["48", "48 horas"],
            ["72", "72 horas"],
          ]}
        />
      </Form>
    </Section>
  );
}

function Shared({ row }: { row: Schemas["SharedView"] }) {
  const { api } = useServices();
  const team = useTeamName(row.team_id);
  const [details, setDetails] = useState(false);
  const revoke = useAction(() =>
    ask(
      api.DELETE("/api/v1/me/envelopes/{envelope_id}", {
        params: { path: { envelope_id: row.id } },
      }),
    ),
  );
  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <RaceLink teamId={row.team_id} raceId={row.race_id} />
          <p className="text-soft">
            {team} · até {formatMoment(row.expires_at)}
          </p>
        </div>
        {row.opened_at ? (
          <Badge tone="info">Aberto a {formatMoment(row.opened_at)}</Badge>
        ) : (
          <Badge>Ainda não aberto</Badge>
        )}
      </div>
      <Failure text={revoke.error} />
      <div className="flex flex-wrap gap-3">
        <Action
          look="danger"
          busy={revoke.busy}
          confirm="Retirar esta partilha? A equipa deixa de poder abrir os dados."
          onClick={() => revoke.act()}
        >
          Retirar
        </Action>
        <Action look="link" onClick={() => setDetails(!details)}>
          {details ? "Esconder campos" : `Ver ${row.fields.length} campos`}
        </Action>
      </div>
      {details ? <p className="text-soft">{row.fields.map(fieldLabel).join(", ")}</p> : null}
    </li>
  );
}
