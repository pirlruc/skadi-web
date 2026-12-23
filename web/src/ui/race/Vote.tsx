import { useQuery } from "@tanstack/react-query";

import { ask } from "../../api/client.ts";
import { count } from "../../labels.ts";
import { useAction, useServices } from "../context.tsx";
import { Section } from "../parts/Page.tsx";
import { Failure } from "../parts/States.tsx";
import { choiceClass } from "../parts/styles.ts";
import { useTeam } from "../session.tsx";

const ANSWERS = [
  [2, "Quero ir"],
  [1, "Talvez"],
  [0, "Não me interessa"],
] as const;

/** Say how interesting a race is. Pressing the same answer again takes it back. */
export function VoteButtons({ raceId }: { raceId: string }) {
  const { api, read } = useServices();
  const team = useTeam();
  const votes = useQuery(read.votes(team.id)).data?.find((row) => row.race_id === raceId);
  const vote = useAction((answer: number) =>
    ask(
      api.PUT("/api/v1/teams/{team_id}/races/{race_id}/vote", {
        params: { path: { team_id: team.id, race_id: raceId } },
        body: { value: votes?.mine === answer ? null : answer },
      }),
    ),
  );
  return (
    <div className="space-y-2">
      <div role="group" aria-label="O teu interesse" className="flex flex-wrap items-center gap-2">
        {ANSWERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            disabled={vote.busy}
            aria-pressed={votes?.mine === value}
            onClick={() => vote.act(value)}
            className={choiceClass(votes?.mine === value)}
          >
            {label}
          </button>
        ))}
        {votes && votes.yes + votes.maybe > 0 ? (
          <span className="text-sm text-soft">
            {count(votes.yes, "pessoa quer", "pessoas querem")} ir
            {votes.maybe ? `, ${votes.maybe} talvez` : ""}
          </span>
        ) : null}
      </div>
      <Failure text={vote.error} />
    </div>
  );
}

/** The vote for a race that the team has not chosen. */
export function Vote({ raceId }: { raceId: string }) {
  return (
    <Section
      title="Gostavas de ir?"
      intro="O teu voto ajuda a equipa a escolher as provas da época."
    >
      <VoteButtons raceId={raceId} />
    </Section>
  );
}
