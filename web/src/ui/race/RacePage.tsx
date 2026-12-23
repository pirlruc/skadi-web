import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Link, useParams } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { formatCents, formatMoment, formatRaceDay, today } from "../../format.ts";
import { changeName, provider, raceTone, raceType, reputation } from "../../labels.ts";
import { safeHref } from "../../urls.ts";
import { useServices } from "../context.tsx";
import { Badge, Facts, Page, Section, Wide } from "../parts/Page.tsx";
import { Loaded, Message } from "../parts/States.tsx";
import { buttonClass } from "../parts/styles.ts";
import { useTeam } from "../session.tsx";
import { Distances } from "./Distances.tsx";
import { RaceState } from "./RaceCard.tsx";
import { Ratings } from "./Ratings.tsx";
import { Roster } from "./Roster.tsx";
import { Signup } from "./Signup.tsx";
import { Spot } from "./Spot.tsx";
import { TermsPanel } from "./TermsPanel.tsx";
import { Trips } from "./Trips.tsx";
import { Vote } from "./Vote.tsx";

type Race = Schemas["RaceView"];

/** Return the race of the address. */
export function useRaceId(): string {
  return useParams().race ?? "";
}

/** Everything about one race: facts, and what the team does with it. */
export function RacePage() {
  const { read } = useServices();
  const team = useTeam();
  const raceId = useRaceId();
  const race = useQuery(read.race(team.id, raceId));
  const season = useQuery(read.seasonRace(team.id, raceId));
  return (
    <Loaded query={race}>
      {(found) => (
        <Loaded query={season}>{(entry) => <RaceContent race={found} entry={entry} />}</Loaded>
      )}
    </Loaded>
  );
}

function RaceContent({ race, entry }: { race: Race; entry: Schemas["SeasonRace"] | null }) {
  const { facts } = race;
  const past = facts.start_date < today();
  const chosen = entry?.terms.stage === "selected" ? entry : null;
  return (
    <Page title={facts.name} back={{ to: "..", label: "Época" }} intro={null}>
      <Head race={race} />
      {past ? null : chosen ? <Signup race={race} entry={chosen} /> : <Vote raceId={race.id} />}
      <TeamLinks race={race} chosen={chosen !== null} past={past} />
      {chosen ? <Roster entry={chosen} /> : null}
      {chosen && !past ? <Trips raceId={race.id} /> : null}
      <Distances race={race} />
      <Prices race={race} />
      <Details facts={facts} />
      <Spot facts={facts} />
      <Ratings race={race} past={past} />
      <News raceId={race.id} />
      <TermsPanel race={race} entry={entry} />
    </Page>
  );
}

const DOCUMENTS = [
  ["registration_url", "Inscrições"],
  ["official_url", "Página da prova"],
  ["regulamento_url", "Regulamento"],
  ["guia_do_atleta_url", "Guia do atleta"],
  ["results_url", "Resultados"],
  ["news_url", "Notícias"],
] as const;

function Head({ race: { facts, withdrawn } }: { race: Race }) {
  const links = DOCUMENTS.flatMap(([key, label]) => {
    const href = safeHref(facts[key]);
    return href ? [{ href, label }] : [];
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={raceTone(facts.event_type)}>{raceType(facts.event_type)}</Badge>
        <RaceState status={facts.status} />
        {(facts.certifications ?? []).map((code) => (
          <Badge key={code}>{reputation(code)}</Badge>
        ))}
      </div>
      <p className="font-medium text-ink tabular-nums">
        {formatRaceDay(facts.start_date)}
        {facts.start_time ? `, ${facts.start_time.slice(0, 5)}` : ""}
        <span className="block font-normal text-soft">
          {[facts.municipality, facts.district].filter(Boolean).join(", ") || "Local por anunciar"}
        </span>
      </p>
      {withdrawn ? (
        <Message tone="warn">
          Esta prova já não está no calendário nacional. Confirma com o organizador.
        </Message>
      ) : null}
      {links.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {links.map(({ href, label }) => (
            <li key={label}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass("quiet")}
              >
                {label}
                <ExternalLink aria-hidden="true" className="size-4" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function TeamLinks({ race, chosen, past }: { race: Race; chosen: boolean; past: boolean }) {
  const team = useTeam();
  const here = `/equipas/${team.id}/provas/${race.id}`;
  return (
    <div className="flex flex-wrap gap-2 empty:hidden">
      {chosen && team.admin ? (
        <Link to={`${here}/inscricoes`} className={buttonClass("quiet")}>
          Gerir inscrições
        </Link>
      ) : null}
      {past ? (
        <Link to={`${here}/resultados`} className={buttonClass("quiet")}>
          Resultados da equipa
        </Link>
      ) : null}
      {race.custom && team.admin ? (
        <Link to={`${here}/editar`} className={buttonClass("quiet")}>
          Editar prova
        </Link>
      ) : null}
    </div>
  );
}

function Prices({ race: { facts } }: { race: Race }) {
  const windows = facts.enrollment_windows ?? [];
  if (windows.length === 0) {
    return null;
  }
  const names = new Map((facts.distances ?? []).map((item) => [item.id, item.name]));
  return (
    <Section title="Preços">
      <Wide label="Tabela de preços">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-soft">
            <tr>
              <th scope="col" className="py-1 pr-3 font-medium">
                Fase
              </th>
              <th scope="col" className="py-1 pr-3 font-medium">
                Até
              </th>
              <th scope="col" className="py-1 pr-3 text-right font-medium">
                Preço
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Federados
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {windows.map((row) => (
              <tr key={row.id} className="tabular-nums">
                <td className="py-2 pr-3 text-ink">
                  {row.phase_name || "Inscrição"}
                  <span className="block text-xs text-soft">
                    {names.get(row.race_distance_id ?? "") ?? ""}
                  </span>
                </td>
                <td className="py-2 pr-3 text-soft">{formatMoment(row.closes_at)}</td>
                <td className="py-2 pr-3 text-right font-medium text-ink">
                  {formatCents(Math.round(Number(row.price_eur) * 100))}
                  {row.insurance_cents ? (
                    <span className="block text-xs font-normal text-soft">
                      + {formatCents(row.insurance_cents)} seguro
                    </span>
                  ) : null}
                </td>
                <td className="py-2 text-right text-ink">
                  {formatCents(row.federated_price_cents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Wide>
    </Section>
  );
}

const yes = (value: boolean | null | undefined) => (value ? "Sim" : null);

function Details({ facts }: { facts: Race["facts"] }) {
  const { logistics = {} } = facts;
  return (
    <Section title="Sobre a prova">
      <Facts
        rows={[
          ["Edição", facts.edition_number ? `${facts.edition_number}.ª` : null],
          ["Conta para", (facts.competitions ?? []).map(reputation).join(", ")],
          ["Cronometragem", facts.timing_provider ? provider(facts.timing_provider) : null],
          ["Tempo por chip", yes(facts.has_chip_timing)],
          ["Marcadores de ritmo", yes(facts.has_pacers)],
          ["Duches", yes(logistics.has_showers)],
          ["Guarda-roupa", yes(logistics.has_bag_drop)],
          ["Transporte", yes(logistics.has_shuttle)],
          ["Refeição", yes(logistics.includes_post_race_meal)],
          ["T-shirt", yes(logistics.includes_tshirt)],
          ["Medalha", yes(logistics.includes_medal)],
          ["Dorsais", logistics.bib_pickup_info],
          ["Material obrigatório", logistics.mandatory_gear_summary],
          ["Trocas e devoluções", logistics.refund_transfer_policy],
        ]}
      />
      <p className="text-xs text-soft">Confirma os dados junto do organizador.</p>
    </Section>
  );
}

function News({ raceId }: { raceId: string }) {
  const { read } = useServices();
  const query = useQuery(read.changes(useTeam().id, raceId));
  return query.data && query.data.length > 0 ? (
    <Section title="Novidades">
      <ul className="space-y-1.5 text-sm">
        {query.data.map((change) => (
          <li key={`${change.kind}${change.detected_at}`} className="text-ink">
            {changeName(change.kind)}{" "}
            <span className="text-soft">· {formatMoment(change.detected_at)}</span>
          </li>
        ))}
      </ul>
    </Section>
  ) : null;
}
