import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ask } from "../../api/client.ts";
import type { Criterion, Scoring } from "../../ranking.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form } from "../parts/Form.tsx";
import { Page, Section } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { NumberInput, RuleEditor } from "./RuleEditor.tsx";

const PRESETS: Readonly<Record<string, string>> = {
  trail: "Trail",
  road: "Estrada",
  mixed: "Estrada e trail",
  youth: "Jovens e atletismo",
  own: "Próprias",
};

/** How the team ranks races, with every number. */
export function ScoringPage() {
  const { read } = useServices();
  const id = useTeam().id;
  const ranking = useQuery(read.ranking(id));
  const presets = useQuery(read.presets());
  return (
    <Page
      title="Pontuação"
      back={{ to: `/equipas/${id}/descobrir`, label: "Descobrir provas" }}
      intro="Cada critério dá a cada prova uma nota de 0 a 100 %, e o peso diz quantos pontos ela vale."
    >
      <Loaded query={presets}>
        {(all) => (
          <Loaded query={ranking}>
            {({ scoring }) => <Editor saved={scoring} presets={all} />}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}

function newRule(taken: readonly Criterion[]): Criterion {
  const numbers = taken.map((rule) => Number(/^custom-(\d+)$/.exec(rule.id)?.[1] ?? 0));
  return {
    kind: "custom",
    id: `custom-${Math.max(0, ...numbers) + 1}`,
    label: "Critério próprio",
    weight: 5,
  };
}

function Editor({ saved, presets }: { saved: Scoring; presets: Scoring[] }) {
  const { api } = useServices();
  const id = useTeam().id;
  const [draft, setDraft] = useState(saved);
  const edit = (change: Partial<Scoring>) => setDraft({ ...draft, preset: "own", ...change });
  const save = useAction(() =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/scoring", {
        params: { path: { team_id: id } },
        body: draft,
      }),
    ),
  );
  const { criteria } = draft;
  const whole = criteria.reduce((sum, rule) => sum + rule.weight, 0);
  return (
    <Form
      onSubmit={() => save.act()}
      submit="Guardar pontuação"
      busy={save.busy}
      error={save.error}
    >
      {save.done ? <Message tone="good">Pontuação guardada.</Message> : null}
      <Section
        title="Ponto de partida"
        intro={`Agora: ${PRESETS[draft.preset] ?? draft.preset}. Escolher outro substitui todas as regras.`}
      >
        <div className="flex flex-wrap gap-2">
          {presets.map((preset) => (
            <Action key={preset.preset} onClick={() => setDraft(preset)}>
              {PRESETS[preset.preset]}
            </Action>
          ))}
        </div>
      </Section>
      <Section
        title="Critérios"
        intro={`Os pesos somam ${Math.round(whole * 10) / 10}.`}
        actions={
          <Action onClick={() => edit({ criteria: [...criteria, newRule(criteria)] })}>
            Acrescentar critério
          </Action>
        }
      >
        {criteria.map((rule) => (
          <RuleEditor
            key={rule.id}
            rule={rule}
            onChange={(next) =>
              edit({ criteria: criteria.map((old) => (old.id === rule.id ? next : old)) })
            }
            onRemove={() => edit({ criteria: criteria.filter((old) => old.id !== rule.id) })}
          />
        ))}
      </Section>
      <General draft={draft} edit={edit} />
    </Form>
  );
}

function General({ draft, edit }: { draft: Scoring; edit: (change: Partial<Scoring>) => void }) {
  return (
    <Section title="Geral">
      <Check
        label="Mostrar a pontuação em 100"
        help="Mesmo que os pesos somem outro valor."
        checked={draft.normalize !== false}
        onChange={(event) => edit({ normalize: event.target.checked })}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberInput
          label="Dias entre provas"
          value={draft.clash_days ?? 6}
          max={60}
          onChange={(clash_days) => edit({ clash_days })}
        />
        <NumberInput
          label="Pontos a tirar se forem mais próximas"
          value={draft.clash_penalty ?? 10}
          onChange={(clash_penalty) => edit({ clash_penalty })}
        />
        <NumberInput
          label="Nota quando faltam dados"
          unit="percent"
          value={draft.unknown ?? 0.3}
          onChange={(unknown) => edit({ unknown })}
        />
      </div>
    </Section>
  );
}
