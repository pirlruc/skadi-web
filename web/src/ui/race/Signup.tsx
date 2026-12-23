import { useState } from "react";

import { ask, type Schemas } from "../../api/client.ts";
import { formatCents, formatMoment, isOver } from "../../format.ts";
import { enrollmentStatus, statusTone } from "../../labels.ts";
import { priceNow, teamShare } from "../../pricing.ts";
import type { OpenVault } from "../../vault/content.ts";
import { USUAL } from "../../vault/fields.ts";
import { signupExpiry } from "../../vault/share.ts";
import { useAction, useServices } from "../context.tsx";
import { Action, Check, Form } from "../parts/Form.tsx";
import { Badge, Facts, Section } from "../parts/Page.tsx";
import { Failure, Message } from "../parts/States.tsx";
import { choiceClass } from "../parts/styles.ts";
import { useTeam } from "../session.tsx";
import { VaultGate } from "../vault/Gate.tsx";
import { useShare } from "../vault/ShareForm.tsx";
import { useVault } from "../vault/VaultProvider.tsx";
import { activeDistances } from "./Distances.tsx";

type Race = Schemas["RaceView"];
type Entry = Schemas["SeasonRace"];
type Enrollment = Schemas["EnrollmentView"];
type Share = ReturnType<typeof useShare>;

/** Say why nobody can sign up now. */
function whyClosed(race: Race, entry: Entry): string | null {
  if (race.facts.status === "cancelled") {
    return "A prova foi cancelada.";
  }
  return isOver(entry.terms.deadline) ? "O prazo da equipa já terminou." : null;
}

/** Sign up, or see the own enrollment. */
export function Signup({ race, entry }: { race: Race; entry: Entry }) {
  const [changing, setChanging] = useState(false);
  const { open } = useVault();
  const mine = entry.mine && entry.mine.status !== "cancelled" ? entry.mine : null;
  if (mine && !changing) {
    return <Mine race={race} entry={entry} mine={mine} onChange={() => setChanging(true)} />;
  }
  const closed = whyClosed(race, entry);
  if (closed) {
    return (
      <Section title="Inscrição">
        <Message tone="warn">{closed} Se ainda quiseres ir, fala com a equipa.</Message>
      </Section>
    );
  }
  const done = () => setChanging(false);
  return open ? (
    <SharingSignup open={open} race={race} entry={entry} onDone={done} />
  ) : (
    <SignupForm race={race} entry={entry} share={null} onDone={done} />
  );
}

function SharingSignup({
  open,
  ...rest
}: {
  open: OpenVault;
  race: Race;
  entry: Entry;
  onDone: () => void;
}) {
  const share = useShare(open, useTeam().id, USUAL);
  return <SignupForm {...rest} share={{ ...share, first: open.content.consent === "signup" }} />;
}

/** Return the distances that the team offers. */
function offered(race: Race, terms: Schemas["Terms"]): Schemas["Distance"][] {
  return activeDistances(race).filter(
    (item) => terms.distance_ids.length === 0 || terms.distance_ids.includes(item.id),
  );
}

function deadlineText(deadline: string | null): string {
  return deadline ? `Prazo da equipa: ${formatMoment(deadline)}.` : "A equipa não marcou um prazo.";
}

type Sharing = (Share & { first: boolean }) | null;

/** The distance and license that the athlete chooses. */
function useChoice(race: Race, entry: Entry) {
  const distances = offered(race, entry.terms);
  const before = entry.mine ?? { distance_id: null, federated: false };
  const [distanceId, setDistanceId] = useState(before.distance_id ?? distances[0]?.id ?? null);
  const [federated, setFederated] = useState(before.federated);
  return { distances, distanceId, setDistanceId, federated, setFederated };
}

function SignupForm({
  race,
  entry,
  share,
  onDone,
}: {
  race: Race;
  entry: Entry;
  share: Sharing;
  onDone: () => void;
}) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, race_id: race.id };
  const choice = useChoice(race, entry);
  const { distanceId, federated } = choice;
  const [wanted, setWanted] = useState(share?.first ?? false);
  const sharing = wanted ? share : null;
  const signUp = useAction(async () => {
    await ask(
      api.PUT("/api/v1/teams/{team_id}/season/{race_id}/me", {
        params: { path },
        body: { distance_id: distanceId, federated },
      }),
    );
    await sharing?.send({
      raceId: race.id,
      distanceId,
      expires: signupExpiry(entry.terms.deadline),
    });
  }, onDone);
  return (
    <Section title="Inscrição" intro={deadlineText(entry.terms.deadline)}>
      <Form
        onSubmit={() => signUp.act()}
        submit="Quero ir"
        busy={signUp.busy || sharing?.ready === false}
        error={signUp.error}
      >
        <DistancePicker {...choice} />
        <Check
          label="Tenho licença federativa"
          help="Pode haver um preço próprio, e o seguro já está incluído na licença."
          checked={federated}
          onChange={(event) => choice.setFederated(event.target.checked)}
        />
        <Cost race={race} terms={entry.terms} distanceId={distanceId} federated={federated} />
        {share ? (
          <Check
            label="Partilhar já os dados para a inscrição"
            help="A equipa inscreve-te sem te voltar a perguntar. A partilha é apagada quando a inscrição fica feita."
            checked={wanted}
            onChange={(event) => setWanted(event.target.checked)}
          />
        ) : null}
        {sharing?.form}
      </Form>
    </Section>
  );
}

function DistancePicker({ distances, distanceId, setDistanceId }: ReturnType<typeof useChoice>) {
  return distances.length > 0 ? (
    <div role="group" aria-label="A tua distância" className="flex flex-wrap gap-2">
      {distances.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.id === distanceId}
          onClick={() => setDistanceId(item.id)}
          className={choiceClass(item.id === distanceId)}
        >
          {item.name}
        </button>
      ))}
    </div>
  ) : (
    <p className="text-sm text-soft">
      O organizador ainda não anunciou as distâncias. Escolhes a tua depois.
    </p>
  );
}

function Cost({
  race,
  terms,
  distanceId,
  federated,
}: {
  race: Race;
  terms: Schemas["Terms"];
  distanceId: string | null;
  federated: boolean;
}) {
  const price = priceNow(race.facts, distanceId, federated);
  if (!price) {
    return <p className="text-sm text-soft">Não há um preço conhecido para hoje.</p>;
  }
  const team = teamShare(terms, price.cents);
  return (
    <div className="space-y-1.5">
      <Facts
        rows={[
          ["Preço hoje", formatCents(price.cents)],
          ["A equipa paga", team ? formatCents(team) : null],
          ["Tu pagas", formatCents(price.cents - team)],
        ]}
      />
      {price.next !== null && price.next > price.cents ? (
        <p className="text-sm text-soft">
          Sobe para {formatCents(price.next)} depois de {formatMoment(price.ends)}.
        </p>
      ) : null}
    </div>
  );
}

function Mine({
  race,
  entry,
  mine,
  onChange,
}: {
  race: Race;
  entry: Entry;
  mine: Enrollment;
  onChange: () => void;
}) {
  const open = mine.status === "interested" || mine.status === "approved";
  return (
    <Section
      title="A tua inscrição"
      actions={<Badge tone={statusTone(mine.status)}>{enrollmentStatus(mine.status)}</Badge>}
    >
      <MyCosts mine={mine} />
      {open ? (
        <>
          <DataState race={race} entry={entry} mine={mine} />
          <Leave raceId={race.id} onChange={onChange} />
        </>
      ) : (
        <p className="text-sm text-soft">
          A inscrição já está no organizador. Para mudares ou desistires, fala com a equipa.
        </p>
      )}
    </Section>
  );
}

function MyCosts({ mine }: { mine: Enrollment }) {
  const price = mine.actual_price_cents ?? mine.quoted_price_cents;
  return (
    <Facts
      rows={[
        ["Distância", mine.distance_name || "Por escolher"],
        ["Dorsal", mine.bib],
        ["Preço", price === null ? null : formatCents(price)],
        ["A equipa paga", mine.team_share_cents ? formatCents(mine.team_share_cents) : null],
        ["Tu pagas", price === null ? null : formatCents(mine.athlete_share_cents)],
      ]}
    />
  );
}

function Leave({ raceId, onChange }: { raceId: string; onChange: () => void }) {
  const { api } = useServices();
  const path = { team_id: useTeam().id, race_id: raceId };
  const leave = useAction(() =>
    ask(api.DELETE("/api/v1/teams/{team_id}/season/{race_id}/me", { params: { path } })),
  );
  return (
    <div className="space-y-2">
      <Failure text={leave.error} />
      <div className="flex flex-wrap gap-2">
        <Action onClick={onChange}>Mudar a inscrição</Action>
        <Action
          look="danger"
          busy={leave.busy}
          confirm="Desistir desta prova? A partilha de dados também é apagada."
          onClick={() => leave.act()}
        >
          Já não vou
        </Action>
      </div>
    </div>
  );
}

function DataState({ race, entry, mine }: { race: Race; entry: Entry; mine: Enrollment }) {
  const [sharing, setSharing] = useState(false);
  if (mine.data === "ready") {
    return (
      <Message tone="good">
        A equipa já pode abrir os teus dados
        {mine.data_until ? `, até ${formatMoment(mine.data_until)}` : ""}.
      </Message>
    );
  }
  if (!sharing) {
    return (
      <Message tone="warn">
        <p>
          {mine.data === "awaiting_approval"
            ? "A equipa pediu os teus dados para te inscrever."
            : "A equipa ainda não tem os teus dados para te inscrever."}
        </p>
        <Action onClick={() => setSharing(true)}>Partilhar dados</Action>
      </Message>
    );
  }
  return (
    <VaultGate>
      {(open) => (
        <ShareNow
          open={open}
          race={race}
          entry={entry}
          mine={mine}
          onDone={() => setSharing(false)}
        />
      )}
    </VaultGate>
  );
}

function ShareNow({
  open,
  race,
  entry,
  mine,
  onDone,
}: {
  open: OpenVault;
  race: Race;
  entry: Entry;
  mine: Enrollment;
  onDone: () => void;
}) {
  const wanted = mine.data_fields.length > 0 ? (mine.data_fields as typeof USUAL) : USUAL;
  const share = useShare(open, useTeam().id, wanted);
  const send = useAction(
    () =>
      share.send({
        raceId: race.id,
        distanceId: mine.distance_id,
        expires: signupExpiry(entry.terms.deadline),
      }),
    onDone,
  );
  return (
    <Form
      onSubmit={() => send.act()}
      submit="Partilhar"
      busy={send.busy || !share.ready}
      error={send.error}
    >
      {share.form}
      <p className="text-xs text-soft">
        A partilha acaba a {formatMoment(signupExpiry(entry.terms.deadline).toISOString())}, ou
        antes, se a inscrição ficar feita ou se a retirares.
      </p>
    </Form>
  );
}
