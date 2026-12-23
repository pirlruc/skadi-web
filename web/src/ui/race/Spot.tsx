import { useEffect, useRef } from "react";

import type { Schemas } from "../../api/client.ts";
import { safeHref } from "../../urls.ts";
import { Section } from "../parts/Page.tsx";
import { buttonClass } from "../parts/styles.ts";

/** Where the race starts, on a map. */
export function Spot({ facts }: { facts: Schemas["RaceView"]["facts"] }) {
  const { latitude, longitude, name } = facts;
  const element = useRef<HTMLDivElement>(null);
  const exact = facts.coords_precision === "exact";
  useEffect(() => {
    if (latitude == null || longitude == null) {
      return undefined;
    }
    let remove = () => {};
    let gone = false;
    void import("../../map.ts").then(({ showSpot }) => {
      if (!gone && element.current) {
        remove = showSpot(element.current, { latitude, longitude, exact, label: name });
      }
    });
    return () => {
      gone = true;
      remove();
    };
  }, [latitude, longitude, exact, name]);
  if (latitude == null || longitude == null) {
    return null;
  }
  const route = safeHref(`https://www.openstreetmap.org/directions?to=${latitude}%2C${longitude}`)!;
  return (
    <Section
      title="Local"
      intro={
        exact
          ? "O ponto marca a partida."
          : "O círculo marca o concelho. O organizador ainda não disse onde é a partida."
      }
    >
      <div
        ref={element}
        role="application"
        aria-label={`Mapa de ${name}`}
        className="isolate h-72 w-full overflow-hidden rounded-lg border border-line"
      />
      <a href={route} target="_blank" rel="noopener noreferrer" className={buttonClass("link")}>
        Como chegar
      </a>
    </Section>
  );
}
