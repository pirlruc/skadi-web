import { CalendarDays, MapPin, Route, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import type { Schemas } from "../../api/client.ts";
import { formatMetres, formatNumber, formatRaceDay } from "../../format.ts";
import { raceTone, raceType } from "../../labels.ts";
import { Badge } from "../parts/Page.tsx";
import { PANEL } from "../parts/styles.ts";
import { useTeam } from "../session.tsx";

type Card = Schemas["RaceCard"];

/** Say the distances in one line, such as 15 · 30 km. */
function distanceText(distances: Card["distances"]): string {
  const lengths = [...new Set(distances.map((item) => item.distance_km))].sort((a, b) => a - b);
  return lengths.length > 0
    ? `${lengths.map(formatNumber).join(" · ")} km`
    : "Distâncias por anunciar";
}

function climbText(distances: Card["distances"]): string {
  const climbs = distances.flatMap((item) =>
    item.elevation_gain_m ? [item.elevation_gain_m] : [],
  );
  return climbs.length > 0 ? ` · até ${formatMetres(Math.max(...climbs))} D+` : "";
}

/** Warn about a race that will not happen as planned. */
export function RaceState({ status }: { status: string | undefined }) {
  if (status === "cancelled") {
    return <Badge tone="bad">Cancelada</Badge>;
  }
  return status === "unconfirmed" ? <Badge tone="warn">Data por confirmar</Badge> : null;
}

/** One race in a list. */
export function RaceCard({
  race,
  going,
  badges,
  children,
}: {
  race: Card;
  going?: number;
  badges?: ReactNode;
  children?: ReactNode;
}) {
  const team = useTeam();
  return (
    <li className={`${PANEL} space-y-3 p-4`}>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={raceTone(race.event_type)}>{raceType(race.event_type)}</Badge>
          <RaceState status={race.status} />
          {badges}
        </div>
        <h3 className="font-semibold break-words">
          <Link
            to={`/equipas/${team.id}/provas/${race.id}`}
            className="text-ink underline-offset-4 hover:underline"
          >
            {race.name}
          </Link>
        </h3>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
          <li className="flex items-center gap-1.5 tabular-nums">
            <CalendarDays aria-hidden="true" className="size-4" />
            {formatRaceDay(race.start_date)}
            {race.start_time ? `, ${race.start_time.slice(0, 5)}` : ""}
          </li>
          <li className="flex items-center gap-1.5">
            <MapPin aria-hidden="true" className="size-4" />
            {[race.municipality, race.district].filter(Boolean).join(", ") || "Local por anunciar"}
          </li>
          <li className="flex items-center gap-1.5">
            <Route aria-hidden="true" className="size-4" />
            {distanceText(race.distances)}
            {climbText(race.distances)}
          </li>
          {going ? (
            <li className="flex items-center gap-1.5">
              <Users aria-hidden="true" className="size-4" />
              {going}
            </li>
          ) : null}
        </ul>
      </div>
      {children}
    </li>
  );
}
