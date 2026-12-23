import { useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { Link } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { formatMoment, formatMonth, today } from "../../format.ts";
import { groupBy } from "../../group.ts";
import { enrollmentStatus, stageName, statusTone } from "../../labels.ts";
import { useServices } from "../context.tsx";
import { ExpiryAlert, QuestionAlert } from "../Home.tsx";
import { Badge, Page } from "../parts/Page.tsx";
import { Empty, Loaded } from "../parts/States.tsx";
import { buttonClass, choiceClass } from "../parts/styles.ts";
import { useParam } from "../parts/useParam.ts";
import { useYear, YearSwitch } from "../parts/Year.tsx";
import { RaceCard } from "../race/RaceCard.tsx";
import { useTeam } from "../session.tsx";

type Card = Schemas["SeasonCard"];

const VIEWS = [
  ["next", "Próximas"],
  ["mine", "As minhas"],
  ["past", "Passadas"],
] as const;
type View = (typeof VIEWS)[number][0];

function inView(card: Card, view: View, now: string): boolean {
  if (view === "mine") {
    return card.mine !== null && card.mine.status !== "cancelled";
  }
  return view === "past" ? card.race.start_date < now : card.race.start_date >= now;
}

/** The coming races, also those of next year, or the races of one past year. */
export function SeasonPage() {
  const [param, setParam] = useParam("vista");
  const view = VIEWS.find(([key]) => key === param)?.[0] ?? "next";
  const setView = (next: View) => setParam(next === "next" ? "" : next);
  return (
    <Page title="Época" actions={view === "past" ? <YearSwitch /> : null}>
      <ExpiryAlert />
      <QuestionAlert />
      <div role="group" aria-label="Provas a mostrar" className="flex flex-wrap gap-2">
        {VIEWS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={choiceClass(view === key)}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "past" ? <PastYear /> : <Coming view={view} />}
    </Page>
  );
}

function pick(cards: readonly Card[], view: View): Card[] {
  const now = today();
  return cards.filter((card) => card.terms.stage !== "dropped" && inView(card, view, now));
}

function PastYear() {
  const { read } = useServices();
  const query = useQuery(read.season(useTeam().id, useYear()));
  return <Loaded query={query}>{(cards) => <Months cards={pick(cards, "past")} />}</Loaded>;
}

function Coming({ view }: { view: View }) {
  const { read } = useServices();
  const team = useTeam();
  const year = Number(today().slice(0, 4));
  const current = useQuery(read.season(team.id, year));
  const following = useQuery(read.season(team.id, year + 1));
  return (
    <Loaded query={current}>
      {(cards) => (
        <Loaded query={following}>
          {(later) => <Months cards={pick([...cards, ...later], view)} />}
        </Loaded>
      )}
    </Loaded>
  );
}

function Months({ cards }: { cards: readonly Card[] }) {
  const team = useTeam();
  if (cards.length === 0) {
    return (
      <Empty title="Sem provas nesta lista">
        <p>
          {team.admin
            ? "Escolhe provas no calendário nacional, ou acrescenta uma que lá não esteja."
            : "Quando a equipa escolher provas, aparecem aqui. Entretanto, podes votar nas que gostavas de fazer."}
        </p>
        <Link to={`/equipas/${team.id}/descobrir`} className={buttonClass()}>
          Descobrir provas
        </Link>
      </Empty>
    );
  }
  return groupBy(cards, (card) => card.race.start_date.slice(0, 7)).map(([month, rows]) => (
    <section key={month} aria-labelledby={`month-${month}`} className="space-y-3">
      <h2 id={`month-${month}`} className="text-sm font-semibold text-soft first-letter:uppercase">
        {formatMonth(month)}
      </h2>
      <ul className="space-y-3">
        {rows.map((card) => (
          <SeasonRow key={card.race.id} card={card} />
        ))}
      </ul>
    </section>
  ));
}

function SeasonRow({ card }: { card: Card }) {
  const { race, terms, mine, going } = card;
  const joined = mine && mine.status !== "cancelled" ? mine : null;
  const badges = (
    <>
      {terms.stage === "candidate" ? <Badge tone="special">{stageName("candidate")}</Badge> : null}
      {joined ? (
        <Badge tone={statusTone(joined.status)}>
          {enrollmentStatus(joined.status)}
          {joined.distance_name ? ` · ${joined.distance_name}` : ""}
        </Badge>
      ) : null}
    </>
  );
  return (
    <RaceCard race={race} going={going} badges={badges}>
      {terms.deadline && race.start_date >= today() ? (
        <p className="flex items-center gap-1.5 text-sm text-soft">
          <CalendarClock aria-hidden="true" className="size-4" />
          Prazo da equipa: {formatMoment(terms.deadline)}
        </p>
      ) : null}
    </RaceCard>
  );
}
