import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatNumber } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, numeric, Select, TextArea, value } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";

type Rating = Schemas["RatingView"];

const PARTS = [
  ["course", "Percurso e marcação"],
  ["aid_stations", "Abastecimentos"],
  ["organization", "Organização"],
  ["value_for_money", "Preço e qualidade"],
] as const;
const MARKS: [string, string][] = [
  ["5", "5, excelente"],
  ["4", "4, boa"],
  ["3", "3, razoável"],
  ["2", "2, fraca"],
  ["1", "1, má"],
];

function Stars({ mark }: { mark: number }) {
  return (
    <span
      role="img"
      aria-label={`${formatNumber(mark)} em 5`}
      className="inline-flex text-amber-ink"
    >
      {[1, 2, 3, 4, 5].map((step) => (
        <Star
          key={step}
          aria-hidden="true"
          className={`size-4 ${step <= Math.round(mark) ? "fill-current" : "opacity-40"}`}
        />
      ))}
    </span>
  );
}

/** What the team thinks of every edition. After a race, a form to rate it. */
export function Ratings({ race, past }: { race: Schemas["RaceView"]; past: boolean }) {
  const { read } = useServices();
  const me = useMe();
  const query = useQuery(read.ratings(useTeam().id, race.id));
  const year = Number(race.facts.start_date.slice(0, 4));
  return (
    <Loaded query={query}>
      {({ average, items }) =>
        past || items.length > 0 ? (
          <Section
            title="Opiniões da equipa"
            actions={
              average === null ? null : (
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  {formatNumber(average)}
                  <Stars mark={average} />
                </span>
              )
            }
          >
            {items.length > 0 ? (
              <ul className="divide-y divide-line">
                {items.map((item) => (
                  <Opinion key={`${item.user_id}${item.year}`} item={item} />
                ))}
              </ul>
            ) : null}
            {past ? (
              <RatingForm
                raceId={race.id}
                mine={items.find((item) => item.user_id === me.id && item.year === year)}
              />
            ) : null}
          </Section>
        ) : null
      }
    </Loaded>
  );
}

function Opinion({ item }: { item: Rating }) {
  const details = PARTS.flatMap(([key, label]) => (item[key] ? [`${label}: ${item[key]}`] : []));
  return (
    <li className="space-y-1 py-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
        {item.alias}, {item.year}
        <Stars mark={item.overall} />
      </p>
      {details.length > 0 ? <p className="text-xs text-soft">{details.join(" · ")}</p> : null}
      {item.tips ? <p className="break-words whitespace-pre-line text-ink">{item.tips}</p> : null}
    </li>
  );
}

function RatingForm({ raceId, mine }: { raceId: string; mine: Rating | undefined }) {
  const { api } = useServices();
  const params = { params: { path: { team_id: useTeam().id, race_id: raceId } } };
  const save = useAction((form: FormData) => {
    const marks = Object.fromEntries(PARTS.map(([key]) => [key, numeric(form, key)]));
    const body = { overall: numeric(form, "overall") ?? 3, ...marks, tips: value(form, "tips") };
    return ask(api.PUT("/api/v1/teams/{team_id}/races/{race_id}/ratings/me", { ...params, body }));
  });
  const remove = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/races/{race_id}/ratings/me", params)),
  );
  return (
    <details open={!mine} className="rounded-lg border border-line p-3">
      <summary className="text-sm font-medium text-ink">
        {mine ? "Mudar a minha opinião" : "Dar a minha opinião"}
      </summary>
      <div className="pt-4">
        <Form
          key={mine ? "known" : "new"}
          onSubmit={save.act}
          submit="Guardar opinião"
          busy={save.busy}
          error={save.error || remove.error}
          look="quiet"
          extra={
            mine ? (
              <Action look="danger" busy={remove.busy} onClick={() => remove.act()}>
                Apagar
              </Action>
            ) : null
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="No geral"
              name="overall"
              defaultValue={String(mine?.overall ?? 4)}
              options={MARKS}
            />
            {PARTS.map(([key, label]) => (
              <Select
                key={key}
                label={label}
                name={key}
                defaultValue={String(mine?.[key] ?? "")}
                options={[["", "Sem opinião"], ...MARKS]}
              />
            ))}
          </div>
          <TextArea
            label="Dicas para quem for"
            name="tips"
            maxLength={1000}
            defaultValue={mine?.tips}
          />
        </Form>
      </div>
    </details>
  );
}
