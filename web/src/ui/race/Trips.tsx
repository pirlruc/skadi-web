import { useQuery } from "@tanstack/react-query";
import { BedDouble, Car } from "lucide-react";
import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatMoment, fromLocalInput } from "../../format.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Form, Input, numeric, Select, value } from "../parts/Form.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure, Loaded } from "../parts/States.tsx";
import { useMe, useTeam } from "../session.tsx";

type Trip = Schemas["TripView"];

/** Shared cars and lodging for a race. */
export function Trips({ raceId }: { raceId: string }) {
  const { read } = useServices();
  const query = useQuery(read.trips(useTeam().id, raceId));
  const [offering, setOffering] = useState(false);
  return (
    <Section
      title="Boleias e alojamento"
      actions={
        offering ? null : <Action onClick={() => setOffering(true)}>Oferecer lugares</Action>
      }
    >
      {offering ? <Offer raceId={raceId} onDone={() => setOffering(false)} /> : null}
      <Loaded query={query}>
        {(trips) =>
          trips.length > 0 ? (
            <ul className="divide-y divide-line">
              {trips.map((trip) => (
                <TripRow key={trip.id} trip={trip} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-soft">Ainda não há ofertas.</p>
          )
        }
      </Loaded>
    </Section>
  );
}

function Offer({ raceId, onDone }: { raceId: string; onDone: () => void }) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, race_id: raceId };
  const offer = useAction(
    (form: FormData) =>
      ask(
        api.POST("/api/v1/teams/{team_id}/season/{race_id}/trips", {
          params: { path },
          body: {
            kind: value(form, "kind") as "car" | "lodging",
            place: value(form, "place"),
            starts_at: fromLocalInput(value(form, "starts_at")),
            places: numeric(form, "places") ?? 1,
            notes: value(form, "notes"),
          },
        }),
      ),
    onDone,
  );
  return (
    <Form
      onSubmit={offer.act}
      submit="Publicar"
      busy={offer.busy}
      error={offer.error}
      extra={<Action onClick={onDone}>Cancelar</Action>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="O quê"
          name="kind"
          options={[
            ["car", "Boleia"],
            ["lodging", "Alojamento"],
          ]}
        />
        <Input
          label="Onde"
          name="place"
          required
          maxLength={80}
          help="Local de saída, ou onde fica o alojamento."
        />
        <Input label="Quando" name="starts_at" type="datetime-local" />
        <Input
          label="Lugares para outros"
          name="places"
          type="number"
          min={1}
          max={50}
          defaultValue={3}
          required
        />
      </div>
      <Input label="Notas" name="notes" maxLength={500} help="Toda a equipa as lê." />
    </Form>
  );
}

/** Say when, how many places are left, and who comes. */
function tripText(trip: Trip): string {
  const left = trip.places - trip.guests.length;
  return [
    trip.starts_at ? formatMoment(trip.starts_at) : "",
    left > 0 ? `${left} de ${trip.places} lugares livres` : "Cheio",
    trip.guests.length > 0 ? `Com ${trip.guests.map((guest) => guest.alias).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function TripRow({ trip }: { trip: Trip }) {
  const team = useTeam();
  const own = trip.host.user_id === useMe().id;
  const Icon = trip.kind === "car" ? Car : BedDouble;
  return (
    <li className="space-y-2 py-3 text-sm">
      <p className="flex items-center gap-2 font-medium text-ink">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-accent" />
        {trip.host.alias}: {trip.place}
      </p>
      <p className="text-soft">{tripText(trip)}</p>
      {trip.notes ? <p className="break-words text-soft">{trip.notes}</p> : null}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {own ? null : <Place trip={trip} />}
        {own || team.admin ? <Withdraw trip={trip} /> : null}
      </div>
    </li>
  );
}

function Place({ trip }: { trip: Trip }) {
  const { api } = useServices();
  const params = { params: { path: { team_id: useTeam().id, trip_id: trip.id } } };
  const me = useMe();
  const going = trip.guests.some((guest) => guest.user_id === me.id);
  const take = useAction(() =>
    ask(
      going
        ? api.DELETE("/api/v1/teams/{team_id}/trips/{trip_id}/place", params)
        : api.PUT("/api/v1/teams/{team_id}/trips/{trip_id}/place", params),
    ),
  );
  return going || trip.guests.length < trip.places ? (
    <>
      <Action busy={take.busy} onClick={() => take.act()}>
        {going ? "Deixar o lugar" : "Ocupar um lugar"}
      </Action>
      <Failure text={take.error} />
    </>
  ) : null;
}

function Withdraw({ trip }: { trip: Trip }) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, trip_id: trip.id };
  const withdraw = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/trips/{trip_id}", { params: { path } })),
  );
  return (
    <>
      <Action
        look="danger"
        busy={withdraw.busy}
        confirm="Retirar esta oferta?"
        onClick={() => withdraw.act()}
      >
        Retirar oferta
      </Action>
      <Failure text={withdraw.error} />
    </>
  );
}
