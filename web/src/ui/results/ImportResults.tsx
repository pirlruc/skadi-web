import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatKm, formatTime } from "../../format.ts";
import { count, OUTCOMES } from "../../labels.ts";
import { courseOf, matchedEntry, type Course } from "../../resultEntry.ts";
import { finishersOf, matchLines, readLines, type Line, type Match } from "../../resultList.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form, Input, numeric, Select } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded, Message } from "../parts/States.tsx";
import { TableInput } from "../parts/TableInput.tsx";
import { useTeam } from "../session.tsx";

type Race = Schemas["RaceView"];

/** Find the team in a result list. Only its own rows are sent. */
export function ImportResults({ race }: { race: Race }) {
  const { read } = useServices();
  const team = useTeam();
  const query = useQuery(read.wanted(team.id, race.id));
  return (
    <Section
      title="Importar resultados"
      intro="A lista é lida neste dispositivo. Só as linhas da equipa e o número de pessoas que terminaram são enviados."
    >
      <Loaded query={query}>
        {(wanted) =>
          wanted.length > 0 ? (
            <Importer race={race} wanted={wanted} />
          ) : (
            <p className="text-sm text-soft">Ninguém da equipa está inscrito nesta prova.</p>
          )
        }
      </Loaded>
    </Section>
  );
}

function Importer({ race, wanted }: { race: Race; wanted: readonly Schemas["Wanted"][] }) {
  const { api } = useServices();
  const team = useTeam();
  const [lines, setLines] = useState<Line[] | null>(null);
  const send = useAction(
    (rows: Schemas["MatchedEntry"][]) =>
      ask(
        api.POST("/api/v1/teams/{team_id}/races/{race_id}/results", {
          params: { path: { team_id: team.id, race_id: race.id } },
          body: { rows },
        }),
      ),
    () => setLines(null),
  );
  if (!lines) {
    return (
      <>
        {send.done ? (
          <Message tone="good">
            Resultados guardados. Os atletas confirmam os que tinham dúvidas.
          </Message>
        ) : null}
        <TableInput
          accept=".csv,.xlsx,.pdf,.json,.txt"
          formats="CSV, XLSX ou PDF com texto."
          onTable={(table) => setLines(readLines(table))}
        />
      </>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-soft">
        A lista tem {count(lines.length, "linha com resultado", "linhas com resultado")}.
      </p>
      <Review race={race} lines={lines} wanted={wanted} busy={send.busy} onSend={send.act} />
      <Failure text={send.error} />
      <Action look="link" onClick={() => setLines(null)}>
        Ler outra lista
      </Action>
    </div>
  );
}

interface ReviewProps {
  race: Race;
  lines: readonly Line[];
  wanted: readonly Schemas["Wanted"][];
  busy: boolean;
  onSend: (rows: Schemas["MatchedEntry"][]) => void;
}

const OWN = "own";

/** What an admin says about a line. Nothing means that the athlete decides when there is a doubt. */
type Answer = "right" | "leave" | null;

/** Return the distance of an athlete: the one of the list, or the one they signed up for. */
function courseFor(
  match: Match,
  chosen: string,
  distances: NonNullable<Race["facts"]["distances"]>,
): Course | null {
  const id = chosen === OWN ? match.wanted.distance_id : chosen;
  const found =
    distances.find((item) => item.id === id) ?? (distances.length === 1 ? distances[0] : undefined);
  return found ? courseOf(found) : null;
}

function Review({ race, lines, wanted, busy, onSend }: ReviewProps) {
  const distances = race.facts.distances ?? [];
  const [distance, setDistance] = useState(OWN);
  const [answers, setAnswers] = useState<Readonly<Record<string, Answer>>>({});
  const matches = matchLines(lines, wanted);
  const missing = wanted.filter(
    (athlete) => !matches.some((match) => match.wanted.user_id === athlete.user_id),
  );
  const send = (form: FormData) => {
    const km = numeric(form, "km");
    const typed = km ? { distance_name: "", distance_km: km, elevation_gain_m: null } : null;
    const rows = matches.flatMap((match) => {
      const answer = answers[match.wanted.user_id];
      const course = courseFor(match, distance, distances) ?? typed;
      return course && answer !== "leave"
        ? [
            matchedEntry(
              { ...match, certain: match.certain || answer === "right" },
              course,
              finishersOf(lines),
            ),
          ]
        : [];
    });
    if (rows.length > 0) {
      onSend(rows);
    }
  };
  const lost = matches.some((match) => !courseFor(match, distance, distances));
  return (
    <Form onSubmit={send} submit="Guardar resultados" busy={busy || matches.length === 0}>
      {distances.length > 1 ? (
        <Select
          label="Esta lista é de"
          name="distance"
          value={distance}
          onChange={(event) => setDistance(event.target.value)}
          options={[
            [OWN, "Distância de cada inscrição"],
            ...distances.map(
              (item) => [item.id, `${item.name} (${formatKm(item.distance_km)})`] as const,
            ),
          ]}
        />
      ) : null}
      {lost ? (
        <Input
          label="Distância (km)"
          name="km"
          type="number"
          step="0.01"
          min="0.1"
          required
          help="Para os atletas sem distância na inscrição."
        />
      ) : null}
      <ul className="divide-y divide-line">
        {matches.map((match) => (
          <MatchRow
            key={match.wanted.user_id}
            match={match}
            answer={answers[match.wanted.user_id]}
            onAnswer={(answer) => setAnswers({ ...answers, [match.wanted.user_id]: answer })}
          />
        ))}
      </ul>
      {missing.length > 0 ? (
        <Message tone="warn">
          Não encontrei: {missing.map((athlete) => athlete.alias).join(", ")}. Cada atleta pode
          escrever o seu resultado.
        </Message>
      ) : null}
    </Form>
  );
}

function MatchRow({
  match: { wanted, line, certain },
  answer,
  onAnswer,
}: {
  match: Match;
  answer: Answer | undefined;
  onAnswer: (answer: Answer) => void;
}) {
  return (
    <li className="space-y-1 py-3 text-sm" aria-label={wanted.alias}>
      <p className="font-medium text-ink">{wanted.alias}</p>
      <p className="text-soft">
        {[
          line.name.trim(),
          line.seconds ? formatTime(line.seconds) : OUTCOMES[line.outcome],
          line.overall ? `${line.overall}.º` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <Check
        label="Guardar este resultado"
        checked={answer !== "leave"}
        onChange={(event) => onAnswer(event.target.checked ? null : "leave")}
      />
      {certain ? null : (
        <Check
          label="Tenho a certeza de que é esta pessoa"
          help="Sem esta marca, o atleta tem de confirmar."
          checked={answer === "right"}
          onChange={(event) => onAnswer(event.target.checked ? "right" : null)}
        />
      )}
    </li>
  );
}
