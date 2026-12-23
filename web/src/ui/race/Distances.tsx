import { useQuery } from "@tanstack/react-query";
import { useState, type PointerEvent } from "react";

import type { Schemas } from "../../api/client.ts";
import { CHART, drawProfile, sampleAt } from "../../elevation.ts";
import { formatKm, formatMetres, formatMoment } from "../../format.ts";
import { safeHref } from "../../urls.ts";
import { useServices } from "../context.tsx";
import { Badge, Facts, Section } from "../parts/Page.tsx";
import { buttonClass, choiceClass } from "../parts/styles.ts";
import { useTeam } from "../session.tsx";

type Race = Schemas["RaceView"];
type Distance = Schemas["Distance"];

/** Return the distances that the organizer still offers. */
export function activeDistances(race: Race): Distance[] {
  return (race.facts.distances ?? []).filter((item) => item.is_active !== false);
}

/** The distances of a race, one at a time. */
export function Distances({ race }: { race: Race }) {
  const distances = activeDistances(race);
  const [picked, setPicked] = useState("");
  const distance = distances.find((item) => item.id === picked) ?? distances[0];
  if (!distance) {
    return null;
  }
  return (
    <Section title="Distâncias">
      {distances.length > 1 ? (
        <div role="group" aria-label="Distância" className="flex flex-wrap gap-2">
          {distances.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === distance.id}
              onClick={() => setPicked(item.id)}
              className={choiceClass(item.id === distance.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      ) : null}
      <OneDistance raceId={race.id} distance={distance} />
    </Section>
  );
}

const optional = <T,>(value: T | null | undefined, show: (value: T) => string) =>
  value === null || value === undefined ? null : show(value);

function OneDistance({ raceId, distance }: { raceId: string; distance: Distance }) {
  const track = safeHref(distance.gpx_url);
  const map = safeHref(distance.course_map_url);
  return (
    <div className="space-y-3">
      {distance.is_youth ? <Badge tone="special">Escalões jovens</Badge> : null}
      <Facts
        rows={[
          ["Distância", formatKm(distance.distance_km)],
          ["Subida (D+)", optional(distance.elevation_gain_m, formatMetres)],
          ["Descida (D−)", optional(distance.elevation_loss_m, formatMetres)],
          ["Altitude máxima", optional(distance.max_altitude_m, formatMetres)],
          ["Partida", optional(distance.start_datetime, formatMoment)],
          [
            "Tempo limite",
            optional(
              distance.cutoff_minutes,
              (minutes) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`,
            ),
          ],
          ["Abastecimentos", optional(distance.aid_stations_count, String)],
          ["Pontos ITRA", optional(distance.itra_points, String)],
          ["Vagas", optional(distance.spots_remaining ?? distance.max_participants, String)],
          ["Idade mínima", optional(distance.min_age, (age) => `${age} anos`)],
        ]}
      />
      {track ? <Elevation raceId={raceId} distance={distance} /> : null}
      <div className="flex flex-wrap gap-4 empty:hidden">
        {track ? (
          <a href={track} target="_blank" rel="noopener noreferrer" className={buttonClass("link")}>
            Percurso GPX
          </a>
        ) : null}
        {map ? (
          <a href={map} target="_blank" rel="noopener noreferrer" className={buttonClass("link")}>
            Mapa do percurso
          </a>
        ) : null}
      </div>
    </div>
  );
}

function Elevation({ raceId, distance }: { raceId: string; distance: Distance }) {
  const { read } = useServices();
  const query = useQuery(read.elevation(useTeam().id, raceId, distance.id));
  const samples = (query.data?.samples ?? []) as unknown as [number, number][];
  const [share, setShare] = useState<number | null>(null);
  const profile = drawProfile(samples);
  if (!profile) {
    return null;
  }
  const point = share === null ? null : sampleAt(samples, share);
  const follow = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setShare((event.clientX - box.left) / box.width);
  };
  return (
    <figure className="space-y-1.5">
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Perfil de ${distance.name}: de ${profile.low} a ${profile.high} metros`}
        onPointerMove={follow}
        onPointerLeave={() => setShare(null)}
        className="h-36 w-full touch-pan-y rounded-lg bg-muted text-accent"
      >
        <polygon points={profile.area} fill="currentColor" opacity="0.18" />
        <polyline
          points={profile.line}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        {share === null ? null : (
          <line
            x1={share * CHART.width}
            x2={share * CHART.width}
            y1="0"
            y2={CHART.height}
            stroke="currentColor"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <figcaption className="flex flex-wrap justify-between gap-2 text-xs text-soft tabular-nums">
        <span>
          {profile.low} a {profile.high} m de altitude
        </span>
        <span>
          {point ? `km ${point[0].toFixed(1)}: ${Math.round(point[1])} m` : formatKm(profile.km)}
        </span>
      </figcaption>
    </figure>
  );
}
