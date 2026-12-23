import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { fromLocalInput, toLocalInput } from "../../format.ts";
import { options, STAGES } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form, Input, numeric, Select, TextArea, value } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { activeDistances } from "./Distances.tsx";

type Race = Schemas["RaceView"];
type Terms = Schemas["Terms"];

const SUBSIDIES: [string, string][] = [
  ["none", "O atleta paga tudo"],
  ["percent", "Percentagem do preço"],
  ["cap", "Valor fixo, no máximo"],
];
const OPINIONS: [string, string][] = [
  ["2", "Muito acima"],
  ["1", "Acima"],
  ["0", "Normal"],
  ["-1", "Abaixo"],
  ["-2", "Muito abaixo"],
];

const NOTHING: Terms = {
  stage: "selected",
  deadline: null,
  distance_ids: [],
  subsidy_kind: "none",
  subsidy_value: 0,
  priority: 0,
  quality: 0,
  notes: "",
};

/** What the team decided about a race. Admins can change it. */
export function TermsPanel({ race, entry }: { race: Race; entry: Schemas["SeasonRace"] | null }) {
  const team = useTeam();
  if (team.admin) {
    return <TermsForm key={entry ? "known" : "new"} race={race} terms={entry?.terms ?? null} />;
  }
  return entry?.terms.notes ? (
    <Section title="Notas da equipa">
      <p className="text-sm break-words whitespace-pre-line text-ink">{entry.terms.notes}</p>
    </Section>
  ) : null;
}

/** Read the subsidy. People write euros, and the API wants cents. */
function subsidy(form: FormData): Pick<Terms, "subsidy_kind" | "subsidy_value"> {
  const kind = value(form, "subsidy_kind");
  const amount = numeric(form, "subsidy_value") ?? 0;
  return {
    subsidy_kind: kind,
    subsidy_value: kind === "none" ? 0 : Math.round(kind === "cap" ? amount * 100 : amount),
  };
}

function readTerms(form: FormData): Schemas["TermsBody"] {
  return {
    stage: value(form, "stage"),
    deadline: fromLocalInput(value(form, "deadline")),
    distance_ids: form.getAll("distance_ids").map(String),
    ...subsidy(form),
    priority: numeric(form, "priority") ?? 0,
    quality: numeric(form, "quality") ?? 0,
    notes: value(form, "notes"),
  } as Schemas["TermsBody"];
}

/** Suggest a deadline two days before the price rises. */
function suggestedDeadline(race: Race): string | null {
  const ends = (race.facts.enrollment_windows ?? []).map(
    (item) => Date.parse(item.closes_at) - 2 * 86_400_000,
  );
  const next = ends.filter((time) => time > Date.now()).sort((a, b) => a - b)[0];
  return next === undefined ? null : new Date(next).toISOString();
}

function TermsForm({ race, terms }: { race: Race; terms: Terms | null }) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, race_id: race.id };
  const known = terms ?? { ...NOTHING, deadline: suggestedDeadline(race) };
  const save = useAction((form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/season/{race_id}", {
        params: { path },
        body: readTerms(form),
      }),
    ),
  );
  return (
    <Section
      title="Decisão da equipa"
      intro={
        terms
          ? undefined
          : "Escolhe a prova para a época, ou põe-na à votação. O prazo sugerido é dois dias antes de o preço subir."
      }
    >
      <Form
        onSubmit={save.act}
        submit={terms ? "Guardar" : "Juntar à época"}
        busy={save.busy}
        error={save.error}
        extra={terms ? <Remove path={path} /> : null}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Estado"
            name="stage"
            defaultValue={known.stage}
            options={options(STAGES)}
          />
          <Input
            label="Prazo da equipa"
            name="deadline"
            type="datetime-local"
            defaultValue={known.deadline ? toLocalInput(known.deadline) : ""}
          />
          <Subsidy terms={known} />
          <Select
            label="Prioridade"
            name="priority"
            defaultValue={String(known.priority)}
            options={OPINIONS}
            help="Conta para a pontuação."
          />
          <Select
            label="Ajuste de qualidade"
            name="quality"
            defaultValue={String(known.quality)}
            options={OPINIONS}
            help="Conta para a pontuação."
          />
        </div>
        <DistanceChoice race={race} chosen={known.distance_ids} />
        <TextArea
          label="Notas para a equipa"
          name="notes"
          maxLength={2000}
          defaultValue={known.notes}
        />
      </Form>
    </Section>
  );
}

function Remove({ path }: { path: { team_id: string; race_id: string } }) {
  const { api } = useServices();
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/season/{race_id}", { params: { path } })),
  );
  return (
    <>
      <Action
        look="danger"
        busy={remove.busy}
        confirm="Tirar esta prova da época?"
        onClick={() => remove.act()}
      >
        Tirar da época
      </Action>
      <Failure text={remove.error} />
    </>
  );
}

function Subsidy({ terms }: { terms: Terms }) {
  const [kind, setKind] = useState(terms.subsidy_kind);
  const cap = kind === "cap";
  return (
    <>
      <Select
        label="Comparticipação"
        name="subsidy_kind"
        value={kind}
        onChange={(event) => setKind(event.target.value)}
        options={SUBSIDIES}
      />
      {kind === "none" ? null : (
        <Input
          label={cap ? "Valor por atleta, em euros" : "Percentagem"}
          name="subsidy_value"
          inputMode="decimal"
          required
          defaultValue={cap ? terms.subsidy_value / 100 : terms.subsidy_value}
        />
      )}
    </>
  );
}

function DistanceChoice({ race, chosen }: { race: Race; chosen: readonly string[] }) {
  const distances = activeDistances(race);
  return distances.length > 1 ? (
    <fieldset>
      <legend className="text-sm font-medium text-ink">Distâncias da equipa</legend>
      <p className="text-xs text-soft">Sem nenhuma marcada, valem todas.</p>
      <div className="grid sm:grid-cols-2">
        {distances.map((item) => (
          <Check
            key={item.id}
            label={item.name}
            name="distance_ids"
            value={item.id}
            defaultChecked={chosen.includes(item.id)}
          />
        ))}
      </div>
    </fieldset>
  ) : null;
}
