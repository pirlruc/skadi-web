import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { needsData, STEPS, type Step } from "../../enrollments.ts";
import { formatCents } from "../../format.ts";
import { count } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check } from "../parts/Form.tsx";
import { Facts, Page, Section } from "../parts/Page.tsx";
import { Empty, Failure, Loaded } from "../parts/States.tsx";
import { useRaceId } from "../race/RacePage.tsx";
import { useTeam } from "../session.tsx";
import { AskData } from "./AskData.tsx";
import { EnrollmentRow } from "./EnrollmentRow.tsx";
import { SharedData } from "./SharedData.tsx";

type Enrollment = Schemas["EnrollmentView"];

/** Where an admin takes the enrollments of a race from interest to bib number. */
export function EnrollmentsPage() {
  const { read } = useServices();
  const team = useTeam();
  const raceId = useRaceId();
  const race = useQuery(read.race(team.id, raceId));
  const query = useQuery(read.enrollments(team.id, raceId));
  return (
    <Page
      title="Inscrições"
      width="wide"
      intro={race.data?.facts.name}
      back={{ to: `/equipas/${team.id}/provas/${raceId}`, label: "Prova" }}
    >
      <Loaded query={query}>
        {(rows) =>
          rows.length > 0 ? (
            <Enrollments rows={rows} />
          ) : (
            <Empty title="Ainda ninguém se inscreveu">
              <p>Os atletas inscrevem-se na página da prova.</p>
            </Empty>
          )
        }
      </Loaded>
    </Page>
  );
}

function Enrollments({ rows }: { rows: readonly Enrollment[] }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const chosen = rows.filter((row) => picked.has(row.id));
  const pick = (id: string, on: boolean) =>
    setPicked(new Set(on ? [...picked, id] : [...picked].filter((item) => item !== id)));
  const all = chosen.length === rows.length;
  return (
    <>
      <Totals rows={rows} />
      <Section title="Atletas">
        <Check
          label={all ? "Desmarcar todos" : "Escolher todos"}
          checked={all}
          onChange={() => setPicked(new Set(all ? [] : rows.map((row) => row.id)))}
        />
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <EnrollmentRow
              key={row.id}
              row={row}
              picked={picked.has(row.id)}
              onPick={(on) => pick(row.id, on)}
            />
          ))}
        </ul>
        <Steps chosen={chosen} />
      </Section>
      <AskData rows={chosen.filter(needsData)} />
      <SharedData rows={rows.filter((row) => row.data === "ready")} />
    </>
  );
}

const sum = (rows: readonly Enrollment[], read: (row: Enrollment) => number | null) =>
  rows.reduce((total, row) => total + (read(row) ?? 0), 0);

function Totals({ rows }: { rows: readonly Enrollment[] }) {
  const active = rows.filter((row) => row.status !== "cancelled");
  return (
    <Section title="Custos desta prova">
      <Facts
        rows={[
          ["Inscrições", String(active.length)],
          [
            "Total",
            formatCents(sum(active, (row) => row.actual_price_cents ?? row.quoted_price_cents)),
          ],
          ["Parte da equipa", formatCents(sum(active, (row) => row.team_share_cents))],
          ["Parte dos atletas", formatCents(sum(active, (row) => row.athlete_share_cents))],
        ]}
      />
    </Section>
  );
}

function Steps({ chosen }: { chosen: readonly Enrollment[] }) {
  const { api } = useServices();
  const team = useTeam();
  const fitting = (step: Step) =>
    chosen
      .filter((row) => (step.from as readonly string[]).includes(row.status))
      .map((row) => row.id);
  const move = useAction((step: Step) =>
    ask(
      api.POST("/api/v1/teams/{team_id}/enrollments/progress", {
        params: { path: { team_id: team.id } },
        body: { enrollment_ids: fitting(step), status: step.status },
      }),
    ),
  );
  if (chosen.length === 0) {
    return (
      <p className="text-sm text-soft">
        Escolhe atletas para aprovar, marcar como inscritos ou pedir dados.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-ink">
        {count(chosen.length, "inscrição escolhida", "inscrições escolhidas")}
      </p>
      <Failure text={move.error} />
      <div className="flex flex-wrap gap-2">
        {STEPS.filter((step) => fitting(step).length > 0).map((step) => (
          <Action
            key={step.status}
            look={step.status === "cancelled" ? "danger" : "quiet"}
            busy={move.busy}
            confirm={step.confirm}
            onClick={() => move.act(step)}
          >
            {step.label} ({fitting(step).length})
          </Action>
        ))}
      </div>
    </div>
  );
}
