/** Portuguese names for the codes of the API. An unknown code stays as it is. */

import type { Tone } from "./ui/parts/styles.ts";

type Names = Readonly<Record<string, string>>;

const named =
  (names: Names) =>
  (code: string): string =>
    names[code] ?? code;

export const RACE_TYPES: Names = {
  trail: "Trail",
  road: "Estrada",
  walk: "Caminhada",
  cross_country: "Corta-mato",
  track: "Pista",
  ocr: "Obstáculos",
};
export const raceType = named(RACE_TYPES);

const TYPE_TONES: Readonly<Record<string, Tone>> = {
  trail: "good",
  road: "info",
  walk: "warn",
  cross_country: "special",
  track: "warn",
  ocr: "special",
};
export const raceTone = (code: string): Tone => TYPE_TONES[code] ?? "neutral";

export const COMPETITIONS: Names = {
  fpa_national_trail_ultra_endurance: "Campeonato Nacional de Trail Ultra Endurance",
  fpa_national_trail_ultra: "Campeonato Nacional de Trail Ultra",
  fpa_national_trail: "Campeonato Nacional de Trail",
  fpa_national_marathon: "Campeonato Nacional de Maratona",
  fpa_national_half_marathon: "Campeonato Nacional de Meia Maratona",
  fpa_national_road: "Campeonato Nacional de Estrada",
  fpa_national_cross_country: "Campeonato Nacional de Corta-Mato",
  atrp_national_trail_ultra_endurance: "Circuito Nacional de Trail Ultra Endurance",
  atrp_national_trail_ultra: "Circuito Nacional de Trail Ultra",
  atrp_national_trail: "Circuito Nacional de Trail",
  regional_championship: "Campeonato regional",
  regional_circuit: "Circuito regional",
};

export const MARKS: Names = {
  ATRP: "ATRP",
  FPA_certified: "Homologada pela FPA",
  World_Athletics: "World Athletics",
  UTMB_Index: "UTMB Index",
  ITRA: "ITRA",
  itra_points: "Pontos ITRA",
  flat: "Percurso plano",
  pacers: "Marcadores de ritmo",
  youth: "Escalões jovens",
};
export const reputation = named({ ...COMPETITIONS, ...MARKS });

export const GROUPS: Names = {
  walk: "Caminhada",
  trail_short: "Trail curto",
  trail_long: "Trail longo",
  ultra: "Ultra",
  youth: "Jovens",
  "5k": "5 km",
  "10k": "10 km",
  half_marathon: "Meia maratona",
  marathon: "Maratona",
};

const PROVIDERS: Names = {
  lap2go: "Lap2Go",
  recordepessoal: "Recorde Pessoal",
  xistarca: "Xistarca",
  werun: "WeRun",
  stopandgo: "Stop and Go",
  acorrer: "Acorrer",
};
export const provider = named(PROVIDERS);

export const STATUSES: Names = {
  interested: "Interessado",
  approved: "Aprovado",
  enrolled: "Inscrito",
  confirmed: "Confirmado",
  cancelled: "Cancelado",
};
export const enrollmentStatus = named(STATUSES);
const STATUS_TONES: Readonly<Record<string, Tone>> = {
  interested: "neutral",
  approved: "info",
  enrolled: "good",
  confirmed: "good",
  cancelled: "bad",
};
export const statusTone = (code: string): Tone => STATUS_TONES[code] ?? "neutral";

export const PAYMENTS: Names = {
  pending: "Por pagar",
  paid_by_team: "Pago pela equipa",
  reimbursed: "Reembolsado",
  paid_by_athlete: "Pago pelo atleta",
};
export const STAGES: Names = {
  candidate: "Em votação",
  selected: "Escolhida",
  dropped: "Posta de lado",
};
export const stageName = named(STAGES);
export const OUTCOMES: Names = { finished: "Terminou", dnf: "Desistiu", dns: "Não partiu" };

export const DISTRICTS = [
  "Aveiro",
  "Beja",
  "Braga",
  "Bragança",
  "Castelo Branco",
  "Coimbra",
  "Évora",
  "Faro",
  "Guarda",
  "Leiria",
  "Lisboa",
  "Portalegre",
  "Porto",
  "Santarém",
  "Setúbal",
  "Viana do Castelo",
  "Vila Real",
  "Viseu",
  "Madeira",
  "Açores",
] as const;

/** Turn names into the options of a list. */
export function options(names: Names): [string, string][] {
  return Object.entries(names);
}

const CHANGES: Readonly<Record<string, string>> = {
  date_changed: "Nova data",
  status_changed: "Novo estado",
  results_published: "Resultados publicados",
  gpx_added: "Percurso GPX disponível",
  guia_added: "Guia do atleta disponível",
  regulamento_added: "Regulamento disponível",
  price_tier_updated: "Preços alterados",
};
export const changeName = named(CHANGES);

/** The people of the count, in the right number. */
export function count(total: number, one: string, many: string): string {
  return `${total} ${total === 1 ? one : many}`;
}

/** Official road distances, as the API names them. */
export const ROAD_DISTANCES: Names = {
  "5K": "5 km",
  "10K": "10 km",
  HM: "Meia maratona",
  M: "Maratona",
};

const AUDIT_ACTIONS: Readonly<Record<string, string>> = {
  requested: "pediu os teus dados",
  shared: "partilhaste dados",
  opened: "abriu os teus dados",
  exported: "exportou os teus dados para um ficheiro",
  revoked: "a partilha foi retirada",
  enrolled: "a inscrição ficou feita, e a partilha foi apagada",
  expired: "a partilha chegou ao fim do prazo e foi apagada",
  rekeyed: "a chave da equipa mudou, e a partilha foi apagada",
  refused: "recusaste um pedido",
  merged: "a prova foi juntada a outra, e a partilha foi apagada",
};

/** Say in Portuguese what an entry of the access log means. A code that this app does not know yet still reads. */
export function auditAction(code: string): string {
  return AUDIT_ACTIONS[code] ?? `houve uma alteração (${code})`;
}
