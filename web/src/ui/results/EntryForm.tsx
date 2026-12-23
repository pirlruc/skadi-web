import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatKm, formatTime } from "../../format.ts";
import { options, OUTCOMES } from "../../labels.ts";
import { courseOf, readTime, type Course } from "../../resultEntry.ts";
import { useAction, useServices } from "../context.tsx";
import { Form, Input, numeric, Select, value } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { useTeam } from "../session.tsx";

type Race = Schemas["RaceView"];
type Result = Schemas["ResultView"];
type Distances = NonNullable<Race["facts"]["distances"]>;

/** Choose a distance of the race, or describe one when the race has none. */
function CourseFields({ distances, own }: { distances: Distances; own?: Result }) {
  if (distances.length > 0) {
    const chosen = distances.find((item) => item.distance_km === own?.distance_km) ?? distances[0];
    return (
      <Select
        label="Distância"
        name="distance"
        defaultValue={chosen?.id}
        options={distances.map((item) => [item.id, `${item.name} (${formatKm(item.distance_km)})`])}
      />
    );
  }
  return (
    <>
      <Input
        label="Distância (km)"
        name="km"
        type="number"
        step="0.01"
        min="0.1"
        required
        defaultValue={own?.distance_km}
      />
      <Input
        label="Desnível positivo (m)"
        name="gain"
        type="number"
        min="0"
        defaultValue={own?.elevation_gain_m ?? ""}
      />
    </>
  );
}

/** Read the distance that the form says. */
function readCourse(form: FormData, distances: Distances): Course {
  const chosen = distances.find((item) => item.id === value(form, "distance"));
  return chosen
    ? courseOf(chosen)
    : {
        distance_name: "",
        distance_km: numeric(form, "km") ?? 0,
        elevation_gain_m: numeric(form, "gain"),
      };
}

function readEntry(form: FormData, distances: Distances): Schemas["Entry"] {
  const outcome = value(form, "outcome") as "finished";
  return {
    ...readCourse(form, distances),
    outcome,
    seconds: readTime(value(form, "time"), outcome),
    overall_rank: numeric(form, "overall_rank"),
    gender_rank: numeric(form, "gender_rank"),
    category_rank: numeric(form, "category_rank"),
    category: value(form, "category"),
    finishers: numeric(form, "finishers"),
  };
}

const RANKS = [
  ["overall_rank", "Lugar na geral"],
  ["gender_rank", "Lugar no género"],
  ["category_rank", "Lugar no escalão"],
  ["finishers", "Quantos terminaram"],
] as const;

/** Write down the own result. */
export function EntryForm({ race, own }: { race: Race; own?: Result }) {
  const { api } = useServices();
  const team = useTeam();
  const distances = race.facts.distances ?? [];
  const [outcome, setOutcome] = useState(own?.outcome ?? "finished");
  const save = useAction(async (form: FormData) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/races/{race_id}/results/me", {
        params: { path: { team_id: team.id, race_id: race.id } },
        body: readEntry(form, distances),
      }),
    ),
  );
  return (
    <Section title={own ? "Corrigir o meu resultado" : "O meu resultado"}>
      <Form
        onSubmit={save.act}
        submit="Guardar resultado"
        look="quiet"
        busy={save.busy}
        error={save.error}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <CourseFields distances={distances} own={own} />
          <Select
            label="Como correu"
            name="outcome"
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
            options={options(OUTCOMES)}
          />
          {outcome === "finished" ? <FinishFields own={own} /> : null}
        </div>
      </Form>
    </Section>
  );
}

function FinishFields({ own }: { own?: Result }) {
  return (
    <>
      <Input
        label="Tempo"
        name="time"
        required
        placeholder="1:23:45"
        defaultValue={own?.seconds ? formatTime(own.seconds) : ""}
      />
      {RANKS.map(([name, label]) => (
        <Input
          key={name}
          label={label}
          name={name}
          type="number"
          min="1"
          defaultValue={own?.[name] ?? ""}
        />
      ))}
      <Input label="Escalão" name="category" maxLength={40} defaultValue={own?.category} />
    </>
  );
}
