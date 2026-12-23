/** One place on a Leaflet map. Pages load this file only when they show a map. */

import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface Spot {
  latitude: number;
  longitude: number;
  /** An exact start line gets a near view. The middle of a municipality gets a wide one. */
  exact: boolean;
  label: string;
}

/** Show a place, and return the way to remove the map. */
export function showSpot(
  element: HTMLElement,
  { latitude, longitude, exact, label }: Spot,
): () => void {
  const map = L.map(element, { scrollWheelZoom: false }).setView(
    [latitude, longitude],
    exact ? 14 : 10,
  );
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);
  const text = document.createElement("span");
  text.textContent = label;
  L.circleMarker([latitude, longitude], {
    radius: exact ? 9 : 22,
    className: "race-marker",
    fillOpacity: exact ? 0.9 : 0.35,
  })
    .bindPopup(text)
    .addTo(map);
  return () => {
    map.remove();
  };
}
