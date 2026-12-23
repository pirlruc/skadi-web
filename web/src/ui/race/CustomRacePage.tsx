import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";

import { ask, type Schemas } from "../../api/client.ts";
import { fromLocalInput, toLocalInput } from "../../format.ts";
import { DISTRICTS, options, RACE_TYPES } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, numeric, Select, value } from "../parts/Form.tsx";
import { Page, Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useTeam } from "../session.tsx";
import { useRaceId } from "./RacePage.tsx";

type Facts = Schemas["RaceView"]["facts"];
type Body = Schemas["CustomRace"];

const LINKS = [
  ["registration_url", "Inscrições"],
  ["official_url", "Página da prova"],
  ["regulamento_url", "Regulamento"],
  ["guia_do_atleta_url", "Guia do atleta"],
  ["results_url", "Resultados"],
] as const;

/** The number of a field such as `distance-0-name`, or nothing for another field. */
function rowNumber(key: string, group: string): string[] {
  const prefix = `${group}-`;
  const suffix = "-name";
  if (!key.startsWith(prefix) || !key.endsWith(suffix)) {
    return [];
  }
  const middle = key.slice(prefix.length, key.length - suffix.length);
  return /^\d+$/.test(middle) ? [middle] : [];
}

/** Read the rows of a repeated group, such as `distance-0-name`. */
function rows<T>(form: FormData, group: string, read: (name: string) => T): T[] {
  const numbers = [...form.keys()].flatMap((key) => rowNumber(key, group));
  return numbers.map((number) => read(`${group}-${number}`));
}

function readBody(form: FormData, facts: Facts | null): Body {
  const links = Object.fromEntries(LINKS.map(([key]) => [key, value(form, key) || null]));
  return {
    name: value(form, "name"),
    event_type: value(form, "event_type") as Body["event_type"],
    municipality: value(form, "municipality"),
    district: value(form, "district"),
    latitude: numeric(form, "latitude"),
    longitude: numeric(form, "longitude"),
    start_date: value(form, "start_date"),
    start_time: value(form, "start_time") || null,
    status: value(form, "status") as "upcoming",
    ...links,
    distances: rows(form, "distance", (at) => ({
      id: value(form, `${at}-id`) || null,
      name: value(form, `${at}-name`),
      distance_km: numeric(form, `${at}-km`) ?? 0,
      elevation_gain_m: numeric(form, `${at}-gain`),
      // The form does not show these, so a change keeps them.
      ...kept(facts, value(form, `${at}-id`)),
    })),
    phases: rows(form, "phase", (at) => ({
      phase_name: value(form, `${at}-name`),
      opens_at: fromLocalInput(value(form, `${at}-opens`)) ?? "",
      closes_at: fromLocalInput(value(form, `${at}-closes`)) ?? "",
      price_eur: numeric(form, `${at}-price`) ?? 0,
    })),
  };
}

function kept(facts: Facts | null, id: string): Partial<Schemas["CustomDistance"]> {
  const known = facts?.distances?.find((item) => item.id === id);
  return known
    ? {
        elevation_loss_m: known.elevation_loss_m,
        start_datetime: known.start_datetime,
        is_youth: known.is_youth,
        gpx_url: known.gpx_url,
      }
    : {};
}

/** Add a race that the national calendar does not have. */
export function NewRacePage() {
  const id = useTeam().id;
  return (
    <Page
      title="Acrescentar prova"
      back={{ to: `/equipas/${id}/descobrir`, label: "Descobrir provas" }}
      intro="Só a tua equipa a vê."
    >
      <RaceForm facts={null} raceId={null} />
    </Page>
  );
}

/** Change or delete a race of the team. */
export function EditRacePage() {
  const { api, read } = useServices();
  const id = useTeam().id;
  const raceId = useRaceId();
  const navigate = useNavigate();
  const query = useQuery(read.race(id, raceId));
  const remove = useAction(
    () =>
      ask(
        api.DELETE("/api/v1/teams/{team_id}/races/{race_id}", {
          params: { path: { team_id: id, race_id: raceId } },
        }),
      ),
    () => void navigate(`/equipas/${id}`),
  );
  return (
    <Page title="Editar prova" back={{ to: `/equipas/${id}/provas/${raceId}`, label: "Prova" }}>
      <Loaded query={query}>{(race) => <RaceForm facts={race.facts} raceId={raceId} />}</Loaded>
      <Failure text={remove.error} />
      <Action
        look="danger"
        busy={remove.busy}
        confirm="Apagar esta prova?"
        onClick={() => remove.act()}
      >
        Apagar prova
      </Action>
    </Page>
  );
}

function RaceForm({ facts, raceId }: { facts: Facts | null; raceId: string | null }) {
  const { api } = useServices();
  const id = useTeam().id;
  const navigate = useNavigate();
  const save = useAction(
    (form: FormData) => {
      const body = readBody(form, facts);
      return ask(
        raceId
          ? api.PUT("/api/v1/teams/{team_id}/races/{race_id}", {
              params: { path: { team_id: id, race_id: raceId } },
              body,
            })
          : api.POST("/api/v1/teams/{team_id}/races", { params: { path: { team_id: id } }, body }),
      );
    },
    (race) => void navigate(`/equipas/${id}/provas/${race.id}`),
  );
  return (
    <Form onSubmit={save.act} submit="Guardar prova" busy={save.busy} error={save.error}>
      <Basics facts={facts} />
      <DistanceRows facts={facts} />
      <PhaseRows facts={facts} />
      <Section title="Ligações">
        <div className="grid gap-4 sm:grid-cols-2">
          {LINKS.map(([key, label]) => (
            <Input
              key={key}
              label={label}
              name={key}
              type="url"
              defaultValue={facts?.[key] ?? ""}
            />
          ))}
        </div>
      </Section>
    </Form>
  );
}

const NEW: Partial<Facts> = { event_type: "trail", district: "Lisboa", status: "upcoming" };

function Basics({ facts }: { facts: Facts | null }) {
  const known = facts ?? NEW;
  return (
    <Section title="A prova">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Nome" name="name" required maxLength={80} defaultValue={known.name} />
        <Select
          label="Tipo"
          name="event_type"
          defaultValue={known.event_type}
          options={options(RACE_TYPES)}
        />
        <Input
          label="Data"
          name="start_date"
          type="date"
          required
          defaultValue={known.start_date}
        />
        <Input label="Hora" name="start_time" type="time" defaultValue={known.start_time ?? ""} />
        <Input
          label="Concelho"
          name="municipality"
          required
          maxLength={80}
          defaultValue={known.municipality}
        />
        <Select
          label="Distrito"
          name="district"
          defaultValue={known.district}
          options={DISTRICTS.map((name) => [name, name] as const)}
        />
        <Input
          label="Latitude"
          name="latitude"
          inputMode="decimal"
          defaultValue={known.latitude ?? ""}
          help="Com a localização, a prova entra no mapa e na pontuação."
        />
        <Input
          label="Longitude"
          name="longitude"
          inputMode="decimal"
          defaultValue={known.longitude ?? ""}
        />
        <Select
          label="Estado"
          name="status"
          defaultValue={known.status}
          options={[
            ["upcoming", "Vai acontecer"],
            ["cancelled", "Cancelada"],
            ["completed", "Já aconteceu"],
          ]}
        />
      </div>
    </Section>
  );
}

/** Keep the numbers of the rows of a repeated group. */
function useRows(first: number) {
  const [numbers, setNumbers] = useState(() => Array.from({ length: first }, (_, index) => index));
  return {
    numbers,
    add: () => setNumbers([...numbers, Math.max(-1, ...numbers) + 1]),
    remove: (number: number) => setNumbers(numbers.filter((other) => other !== number)),
  };
}

function DistanceRows({ facts }: { facts: Facts | null }) {
  const known = facts?.distances ?? [];
  const { numbers, add, remove } = useRows(Math.max(known.length, 1));
  return (
    <Section title="Distâncias" actions={<Action onClick={add}>Acrescentar distância</Action>}>
      {numbers.map((number) => (
        <div
          key={number}
          className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <input
            type="hidden"
            name={`distance-${number}-id`}
            defaultValue={known[number]?.id ?? ""}
          />
          <Input
            label="Nome da distância"
            name={`distance-${number}-name`}
            required
            maxLength={80}
            defaultValue={known[number]?.name}
          />
          <Input
            label="Quilómetros"
            name={`distance-${number}-km`}
            inputMode="decimal"
            required
            defaultValue={known[number]?.distance_km}
          />
          <Input
            label="Subida (m)"
            name={`distance-${number}-gain`}
            inputMode="numeric"
            defaultValue={known[number]?.elevation_gain_m ?? ""}
          />
          <Action
            busy={numbers.length === 1}
            label={`Tirar a distância ${number + 1}`}
            onClick={() => remove(number)}
          >
            Tirar
          </Action>
        </div>
      ))}
    </Section>
  );
}

const local = (iso: string | undefined) => (iso ? toLocalInput(iso) : "");

function PhaseRows({ facts }: { facts: Facts | null }) {
  const known = facts?.enrollment_windows ?? [];
  const { numbers, add, remove } = useRows(known.length);
  return (
    <Section title="Preços" actions={<Action onClick={add}>Acrescentar fase</Action>}>
      {numbers.map((number) => (
        <div key={number} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
          <Input
            label="Nome da fase"
            name={`phase-${number}-name`}
            required
            maxLength={80}
            defaultValue={known[number]?.phase_name}
          />
          <Input
            label="Abre"
            name={`phase-${number}-opens`}
            type="datetime-local"
            required
            defaultValue={local(known[number]?.opens_at)}
          />
          <Input
            label="Fecha"
            name={`phase-${number}-closes`}
            type="datetime-local"
            required
            defaultValue={local(known[number]?.closes_at)}
          />
          <Input
            label="Preço (€)"
            name={`phase-${number}-price`}
            inputMode="decimal"
            required
            defaultValue={known[number]?.price_eur}
          />
          <Action label={`Tirar a fase ${number + 1}`} onClick={() => remove(number)}>
            Tirar
          </Action>
        </div>
      ))}
    </Section>
  );
}
