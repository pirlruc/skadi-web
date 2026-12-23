/** Fictional data that the tests share. */

import type { Schemas } from "../api/client.ts";

export const ids = {
  ana: "00000000-0000-4000-8000-0000000000a1",
  rui: "00000000-0000-4000-8000-0000000000a2",
  team: "00000000-0000-4000-8000-0000000000b1",
  race: "00000000-0000-4000-8000-0000000000c1",
  short: "00000000-0000-4000-8000-0000000000d1",
  long: "00000000-0000-4000-8000-0000000000d2",
  enrollment: "00000000-0000-4000-8000-0000000000e1",
  other: "00000000-0000-4000-8000-0000000000f1",
  third: "00000000-0000-4000-8000-0000000000f2",
} as const;

export const teamPath = `/equipas/${ids.team}`;

/** Build the signed-in account. */
export function me(role: "admin" | "athlete" = "athlete"): Schemas["Me"] {
  return {
    id: ids.ana,
    email: "ana@example.org",
    alias: "Ana",
    csrf_token: "token",
    teams: [{ id: ids.team, name: "Lebres", role }],
  };
}

/** Build a past or future moment. */
export function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

export const card: Schemas["RaceCard"] = {
  id: ids.race,
  custom: false,
  name: "Trail da Serra Fictícia",
  event_type: "trail",
  sub_discipline: "",
  region: "mainland",
  district: "Lisboa",
  municipality: "Sintra",
  latitude: 38.8,
  longitude: -9.4,
  start_date: inDays(40).slice(0, 10),
  start_time: "09:30",
  status: "upcoming",
  series_key: "trail-da-serra-ficticia",
  certifications: ["ATRP"],
  competitions: ["atrp_national_trail"],
  distances: [
    {
      id: ids.short,
      name: "Curto",
      distance_km: 15,
      distance_bucket: "short_trail",
      elevation_gain_m: 600,
      is_youth: false,
    },
    {
      id: ids.long,
      name: "Longo",
      distance_km: 30,
      distance_bucket: "long_trail",
      elevation_gain_m: 1500,
      is_youth: false,
    },
  ],
  opens_at: inDays(-10),
  closes_at: inDays(20),
  price_from_eur: "18.00",
};

export const race: Schemas["RaceView"] = {
  id: ids.race,
  custom: false,
  withdrawn: false,
  updated_at: inDays(-1),
  facts: {
    name: card.name,
    event_type: "trail",
    district: "Lisboa",
    municipality: "Sintra",
    latitude: 38.8,
    longitude: -9.4,
    coords_precision: "exact",
    start_date: card.start_date,
    start_time: "09:30",
    status: "upcoming",
    series_key: card.series_key,
    edition_number: 12,
    certifications: ["ATRP"],
    competitions: ["atrp_national_trail"],
    timing_provider: "lap2go",
    has_chip_timing: true,
    registration_url: "https://example.invalid/inscricao",
    official_url: "https://example.invalid",
    regulamento_url: "https://example.invalid/regulamento.pdf",
    guia_do_atleta_url: null,
    results_url: null,
    distances: [
      {
        id: ids.short,
        name: "Curto",
        distance_km: 15,
        elevation_gain_m: 600,
        elevation_loss_m: 590,
        gpx_url: "https://example.invalid/15.gpx",
      },
      {
        id: ids.long,
        name: "Longo",
        distance_km: 30,
        elevation_gain_m: 1500,
        elevation_loss_m: 1500,
      },
    ],
    enrollment_windows: [
      {
        id: ids.other,
        race_distance_id: ids.short,
        phase_name: "1.ª fase",
        opens_at: inDays(-10),
        closes_at: inDays(5),
        price_eur: "18.00",
        federated_price_cents: 1500,
        insurance_cents: 250,
      },
      {
        id: ids.rui,
        race_distance_id: ids.short,
        phase_name: "2.ª fase",
        opens_at: inDays(5),
        closes_at: inDays(20),
        price_eur: "22.00",
      },
    ],
    logistics: {
      has_showers: true,
      has_bag_drop: true,
      mandatory_gear_summary: "Manta térmica e apito.",
    },
  },
};

export const enrollment: Schemas["EnrollmentView"] = {
  id: ids.enrollment,
  user_id: ids.ana,
  alias: "Ana",
  distance_id: ids.short,
  distance_name: "Curto",
  federated: false,
  status: "interested",
  bib: null,
  tier_name: "1.ª fase",
  quoted_price_cents: 2050,
  actual_price_cents: null,
  team_share_cents: 1000,
  athlete_share_cents: 1050,
  payment: "pending",
  today: {
    tier_name: "1.ª fase",
    price_cents: 1800,
    insurance_cents: 250,
    ends_at: inDays(5),
    next_price_cents: 2200,
  },
  data: "missing",
  data_fields: [],
  data_until: null,
};

export const terms: Schemas["Terms"] = {
  stage: "selected",
  deadline: inDays(3),
  distance_ids: [ids.short, ids.long],
  subsidy_kind: "cap",
  subsidy_value: 1000,
  priority: 0,
  quality: 0,
  notes: "",
};

export const seasonRace: Schemas["SeasonRace"] = {
  race_id: ids.race,
  terms,
  mine: null,
  runners: [
    {
      user_id: ids.rui,
      alias: "Rui",
      distance_id: ids.long,
      distance_name: "Longo",
      status: "approved",
    },
  ],
};

export const scoring: Schemas["Scoring"] = {
  preset: "trail",
  normalize: true,
  clash_days: 6,
  clash_penalty: 10,
  unknown: 0.3,
  criteria: [
    {
      kind: "proximity",
      id: "near",
      label: "Proximidade",
      weight: 30,
      mode: "brackets",
      brackets: [
        { km: 50, score: 1 },
        { km: 100, score: 0.5 },
      ],
      beyond: 0,
      half_km: 60,
    },
    { kind: "reputation", id: "fame", label: "Reputação", weight: 20, points: { ATRP: 0.5 } },
    {
      kind: "variety",
      id: "variety",
      label: "Variedade",
      weight: 10,
      groups: ["trail_short", "trail_long"],
      steps: [0, 0.5, 1],
    },
    {
      kind: "custom",
      id: "custom-1",
      label: "Verão",
      weight: 0,
      districts: ["Lisboa"],
      event_types: [],
      months: [7],
      words: ["serra"],
    },
    { kind: "price", id: "price", label: "Preço", weight: 40, expensive_eur: 30 },
  ],
};

const otherCard = {
  ...card,
  id: ids.other,
  custom: true,
  name: "Corrida do Rio Inventado",
  event_type: "road",
  municipality: "Porto",
  district: "Porto",
  start_date: inDays(75).slice(0, 10),
  start_time: null,
  status: "unconfirmed",
  distances: [],
  certifications: [],
};

export const cards: Schemas["RaceCard"][] = [card, otherCard];

export const ranking: Schemas["Ranking"] = {
  scoring,
  items: [
    {
      race_id: ids.race,
      home_km: 20,
      stage: null,
      score: { parts: [1, 0.5, 1, 0, 0.2], unknown: [4], clash: true, total: 48 },
    },
    {
      race_id: ids.other,
      home_km: 300,
      stage: "candidate",
      score: { parts: [0, 0, 0, 0, 1], unknown: [], clash: false, total: 40 },
    },
  ],
};
