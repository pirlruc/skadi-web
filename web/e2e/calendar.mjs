/** A sports-scraper API with made-up races, for the browser tests. */

import { createServer } from "node:http";

const DAY = 86_400_000;
const day = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const moment = (days) => new Date(Date.now() + days * DAY).toISOString();
const ident = (race, part = 0) =>
  `00000000-0000-4000-8000-${String(race * 100 + part).padStart(12, "0")}`;

const distance = (race, part, name, km, gain) => ({
  id: ident(race, part),
  name,
  distance_km: km,
  elevation_gain_m: gain,
  cutoff_minutes: gain ? Math.round(km * 12) : null,
  aid_stations_count: Math.round(km / 8),
  start_datetime: null,
});
const phase = (race, part, name, opens, closes, price) => ({
  id: ident(race, part),
  phase_name: name,
  opens_at: moment(opens),
  closes_at: moment(closes),
  price_eur: price,
  federated_price_cents: null,
  insurance_cents: 250,
});

const race = (number, name, type, days, place, courses) => ({
  id: ident(number),
  name,
  event_type: type,
  sub_discipline: type,
  start_date: day(days),
  start_time: "09:00:00",
  status: "upcoming",
  series_key: name.toLowerCase(),
  edition_number: number + 3,
  municipality: place[0],
  district: place[1],
  latitude: place[2],
  longitude: place[3],
  coords_precision: "exact",
  certifications: type === "trail" ? ["ITRA"] : [],
  official_url: "https://example.org/prova",
  registration_url: "https://example.org/inscricao",
  distances: courses.map(([label, km, gain], index) =>
    distance(number, index + 1, label, km, gain),
  ),
  enrollment_windows: [
    phase(number, 50, "1.ª fase", -10, 12, "18.00"),
    phase(number, 51, "2.ª fase", 12, 30, "24.00"),
  ],
  logistics: { has_showers: true, includes_medal: true },
});

const SINTRA = ["Sintra", "Lisboa", 38.8, -9.38];
const RACES = [
  race(1, "Trail da Serra Alta", "trail", 60, SINTRA, [
    ["Trail Longo", 25, 1200],
    ["Trail Curto", 12, 450],
  ]),
  race(2, "Corrida do Rio", "road", 45, ["Lisboa", "Lisboa", 38.7, -9.15], [["10 km", 10, null]]),
  race(
    3,
    "Meia Maratona do Mar",
    "road",
    90,
    ["Aveiro", "Aveiro", 40.64, -8.65],
    [["Meia Maratona", 21.1, null]],
  ),
  race(
    4,
    "Ultra dos Penedos",
    "trail",
    130,
    ["Arouca", "Aveiro", 40.93, -8.25],
    [
      ["Ultra", 52, 2900],
      ["Trail", 21, 1100],
    ],
  ),
  race(
    5,
    "Trail do Castelo Velho com um nome muito comprido para caber num telemóvel",
    "trail",
    62,
    ["Mafra", "Lisboa", 38.94, -9.33],
    [["Trail", 17, 600]],
  ),
  ...Array.from({ length: 24 }, (_, index) =>
    race(
      index + 6,
      `Corrida da Aldeia ${index + 1}`,
      "road",
      70 + index * 9,
      ["Coimbra", "Coimbra", 40.2, -8.41],
      [["10 km", 10, null]],
    ),
  ),
];

function answer(path) {
  if (path === "/events") {
    return { items: RACES.map(({ id }) => ({ id })), next_cursor: null };
  }
  if (path === "/events/changes") {
    return { items: [], next_cursor: null };
  }
  if (path.endsWith("/elevation")) {
    return {
      samples: Array.from({ length: 40 }, (_, index) => [
        index * 0.6,
        200 + Math.round(180 * Math.sin(index / 5)) + index * 4,
      ]),
    };
  }
  return RACES.find(({ id }) => path === `/events/${id}`) ?? null;
}

createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://calendar");
  const body = answer(pathname.replace("/api/v1", ""));
  response
    .writeHead(body ? 200 : 404, { "Content-Type": "application/json" })
    .end(JSON.stringify(body ?? {}));
}).listen(8000);
