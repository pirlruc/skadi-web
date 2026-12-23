/** The settings of one criterion. Shares are percentages on screen and numbers from 0 to 1 in the API. */

import type { Schemas } from "../../api/client.ts";
import { COMPETITIONS, DISTRICTS, GROUPS, MARKS, options, RACE_TYPES } from "../../labels.ts";
import type { Criterion } from "../../ranking.ts";
import { Action, Check, Input, Select } from "../parts/Form.tsx";

type Change<T> = (next: T) => void;
type Kind = NonNullable<Criterion["kind"]>;
type Unit = "percent" | "plain";

const percent = (share: number) => String(Math.round(share * 1000) / 10);

/** A number input that keeps the number, not the text. */
export function NumberInput({
  label,
  value,
  unit = "plain",
  max,
  onChange,
}: {
  label: string;
  value: number;
  unit?: Unit;
  max?: number;
  onChange: Change<number>;
}) {
  const scale = unit === "percent" ? 100 : 1;
  return (
    <Input
      label={unit === "percent" ? `${label} (%)` : label}
      type="number"
      min={0}
      max={unit === "percent" ? 100 : max}
      step="any"
      required
      value={unit === "percent" ? percent(value) : value}
      onChange={(event) => onChange(Number(event.target.value) / scale)}
    />
  );
}

// Every number of a criterion, with the value that counts when it is not sent.
const NUMBERS: Readonly<
  Record<Kind, readonly (readonly [key: string, label: string, unit: Unit, fallback: number])[]>
> = {
  proximity: [
    ["beyond", "Para lá do último escalão", "percent", 0],
    ["half_km", "Distância em que a pontuação cai para metade (km)", "plain", 60],
  ],
  reputation: [],
  variety: [],
  quality: [
    ["ratings", "Opiniões da equipa", "percent", 0.4],
    ["maturity", "Número de edições", "percent", 0.2],
    ["documents", "Documentos publicados", "percent", 0.2],
    ["logistics", "Serviços no dia", "percent", 0.2],
    ["mature_after", "Edições para o máximo", "plain", 10],
  ],
  interest: [
    ["votes", "Votos", "percent", 0.5],
    ["spacing", "Data livre", "percent", 0.25],
    ["priority", "Prioridade", "percent", 0.25],
    ["price", "Preço", "percent", 0],
    ["expensive_eur", "Preço que vale zero (€)", "plain", 40],
  ],
  attendance: [
    ["editions", "Edições em que a equipa foi", "percent", 0.5],
    ["athletes", "Atletas por edição", "percent", 0.5],
    ["full_editions", "Edições para o máximo", "plain", 4],
    ["full_athletes", "Atletas para o máximo", "plain", 8],
    ["recency", "Valor de cada ano mais antigo", "percent", 1],
  ],
  price: [["expensive_eur", "Preço que vale zero (€)", "plain", 30]],
  custom: [],
};

function Numbers({ rule, onChange }: { rule: Criterion; onChange: Change<Criterion> }) {
  const values = rule as unknown as Record<string, number | undefined>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {NUMBERS[rule.kind ?? "custom"].map(([key, label, unit, fallback]) => (
        <NumberInput
          key={key}
          label={label}
          unit={unit}
          value={values[key] ?? fallback}
          onChange={(next) => onChange({ ...rule, [key]: next })}
        />
      ))}
    </div>
  );
}

function Brackets({ rule, onChange }: { rule: Schemas["Proximity"]; onChange: Change<Criterion> }) {
  const set = (brackets: Schemas["Bracket"][]) => onChange({ ...rule, brackets });
  const edit = (at: number, change: Partial<Schemas["Bracket"]>) =>
    set(rule.brackets.map((item, index) => (index === at ? { ...item, ...change } : item)));
  return (
    <div className="space-y-3">
      <Select
        label="Como contar"
        value={rule.mode ?? "brackets"}
        onChange={(event) =>
          onChange({ ...rule, mode: event.target.value as "brackets" | "decay" })
        }
        options={[
          ["brackets", "Por escalões de distância"],
          ["decay", "Desce aos poucos com a distância"],
        ]}
      />
      {rule.mode === "decay" ? null : (
        <>
          <ul className="space-y-2">
            {rule.brackets.map((item, index) => (
              <li key={index} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                <NumberInput
                  label="Até (km)"
                  value={item.km}
                  onChange={(km) => edit(index, { km })}
                />
                <NumberInput
                  label="Pontuação"
                  unit="percent"
                  value={item.score}
                  onChange={(score) => edit(index, { score })}
                />
                <Action
                  label={`Tirar o escalão ${index + 1}`}
                  busy={rule.brackets.length === 1}
                  onClick={() => set(rule.brackets.filter((_, at) => at !== index))}
                >
                  Tirar
                </Action>
              </li>
            ))}
          </ul>
          <Action
            onClick={() =>
              set([...rule.brackets, { km: (rule.brackets.at(-1)?.km ?? 0) + 50, score: 0 }])
            }
          >
            Acrescentar escalão
          </Action>
        </>
      )}
    </div>
  );
}

function Points({ rule, onChange }: { rule: Schemas["Reputation"]; onChange: Change<Criterion> }) {
  const points = rule.points as Record<string, number>;
  const set = (code: string, value: number) => {
    // A point of zero is left out.
    const entries = Object.entries({ ...points, [code]: value }).filter(([, share]) => share > 0);
    onChange({ ...rule, points: Object.fromEntries(entries) });
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options({ ...COMPETITIONS, ...MARKS }).map(([code, label]) => (
        <NumberInput
          key={code}
          label={label}
          unit="percent"
          value={points[code] ?? 0}
          onChange={(value) => set(code, value)}
        />
      ))}
    </div>
  );
}

/** Switch one value of a list on or off. */
function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
}

function Choices<T extends string | number>({
  title,
  all,
  chosen,
  onChange,
}: {
  title: string;
  all: readonly (readonly [T, string])[];
  chosen: readonly T[];
  onChange: Change<T[]>;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">{title}</legend>
      <div className="grid grid-cols-2 sm:grid-cols-3">
        {all.map(([code, label]) => (
          <Check
            key={code}
            label={label}
            checked={chosen.includes(code)}
            onChange={() => onChange(toggled(chosen, code))}
          />
        ))}
      </div>
    </fieldset>
  );
}

function Variety({ rule, onChange }: { rule: Schemas["Variety"]; onChange: Change<Criterion> }) {
  return (
    <div className="space-y-3">
      <Choices
        title="Tipos que contam"
        all={options(GROUPS)}
        chosen={rule.groups}
        onChange={(groups) => onChange({ ...rule, groups })}
      />
      <div className="grid gap-3 sm:grid-cols-4">
        {rule.steps.map((step, index) => (
          <NumberInput
            key={index}
            label={`Com ${index + 1}`}
            unit="percent"
            value={step}
            onChange={(next) =>
              onChange({ ...rule, steps: rule.steps.map((old, at) => (at === index ? next : old)) })
            }
          />
        ))}
      </div>
    </div>
  );
}

const MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
].map((name, index) => [index + 1, name] as const);
const PLACES = DISTRICTS.map((name) => [name, name] as const);

function Own({ rule, onChange }: { rule: Schemas["Custom"]; onChange: Change<Criterion> }) {
  const words = (text: string) =>
    text
      .split(",")
      .map((word) => word.trim())
      .filter(Boolean);
  return (
    <div className="space-y-3">
      <p className="text-sm text-soft">
        Uma prova ganha todos os pontos quando cumpre cada lista que não esteja vazia.
      </p>
      <Choices
        title="Distritos"
        all={PLACES}
        chosen={rule.districts ?? []}
        onChange={(districts) => onChange({ ...rule, districts })}
      />
      <Choices
        title="Tipos de prova"
        all={options(RACE_TYPES)}
        chosen={rule.event_types ?? []}
        onChange={(event_types) => onChange({ ...rule, event_types })}
      />
      <Choices
        title="Meses"
        all={MONTHS}
        chosen={rule.months ?? []}
        onChange={(months) => onChange({ ...rule, months })}
      />
      <Input
        label="Palavras no nome"
        help="Separadas por vírgulas. Basta uma."
        defaultValue={(rule.words ?? []).join(", ")}
        onBlur={(event) => onChange({ ...rule, words: words(event.target.value) })}
      />
    </div>
  );
}

function Details({ rule, onChange }: { rule: Criterion; onChange: Change<Criterion> }) {
  switch (rule.kind) {
    case "proximity":
      return <Brackets rule={rule} onChange={onChange} />;
    case "reputation":
      return <Points rule={rule} onChange={onChange} />;
    case "variety":
      return <Variety rule={rule} onChange={onChange} />;
    case "custom":
      return <Own rule={rule} onChange={onChange} />;
    default:
      return null;
  }
}

/** One criterion: its name, its weight, and its rules. */
export function RuleEditor({
  rule,
  onChange,
  onRemove,
}: {
  rule: Criterion;
  onChange: Change<Criterion>;
  onRemove: () => void;
}) {
  return (
    <details className="rounded-lg border border-line p-3">
      <summary className="text-sm font-semibold text-ink">
        {rule.label} <span className="font-normal text-soft">· {rule.weight} pontos</span>
      </summary>
      <div className="space-y-4 pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Nome do critério"
            value={rule.label}
            required
            maxLength={80}
            onChange={(event) => onChange({ ...rule, label: event.target.value })}
          />
          <NumberInput
            label="Peso (0 desliga)"
            value={rule.weight}
            max={1000}
            onChange={(weight) => onChange({ ...rule, weight })}
          />
        </div>
        <Details rule={rule} onChange={onChange} />
        <Numbers rule={rule} onChange={onChange} />
        <Action look="danger" onClick={onRemove}>
          Tirar este critério
        </Action>
      </div>
    </details>
  );
}
