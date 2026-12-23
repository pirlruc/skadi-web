/** The enrollment data of an athlete: names, order, and checks. */

import type { FieldName, Profile } from "../crypto/vault.ts";

interface Field {
  name: FieldName;
  label: string;
  type: "text" | "date" | "tel" | "select";
  help?: string;
  options?: readonly (readonly [string, string])[];
  autoComplete?: string;
}

/** Every field, in the order of the form. */
export const FIELDS: readonly Field[] = [
  { name: "full_name", label: "Nome completo", type: "text", autoComplete: "name" },
  { name: "birth_date", label: "Data de nascimento", type: "date", autoComplete: "bday" },
  {
    name: "gender",
    label: "Género",
    type: "select",
    options: [
      ["F", "Feminino"],
      ["M", "Masculino"],
      ["X", "Outro"],
    ],
  },
  {
    name: "nationality",
    label: "Nacionalidade",
    type: "text",
    help: "Duas letras, como PT.",
    autoComplete: "country",
  },
  { name: "id_document", label: "Cartão de Cidadão ou BI", type: "text" },
  { name: "tax_number", label: "NIF", type: "text", help: "Nove algarismos." },
  {
    name: "phone",
    label: "Telemóvel",
    type: "tel",
    help: "Com indicativo, como +351912345678.",
    autoComplete: "tel",
  },
  {
    name: "emergency_contact",
    label: "Contacto de emergência",
    type: "text",
    help: "Nome e telefone.",
  },
  {
    name: "shirt_size",
    label: "Tamanho da t-shirt",
    type: "select",
    options: ["XXS", "XS", "S", "M", "L", "XL", "XXL"].map((size) => [size, size] as const),
  },
  { name: "license_number", label: "Licença FPA ou ATRP", type: "text" },
  { name: "license_expiry", label: "Validade da licença", type: "date" },
  { name: "medical_expiry", label: "Validade do exame médico", type: "date" },
  { name: "meal_preference", label: "Refeição", type: "text", help: "Por exemplo, vegetariana." },
];

const LABELS = new Map(FIELDS.map((field) => [field.name as string, field.label]));

/** What a registration form usually asks for. */
export const USUAL: readonly FieldName[] = [
  "full_name",
  "birth_date",
  "gender",
  "nationality",
  "id_document",
  "tax_number",
  "phone",
  "emergency_contact",
  "shirt_size",
  "license_number",
];

/** Name a field in Portuguese. */
export function fieldLabel(name: string): string {
  return LABELS.get(name) ?? name;
}

/** List the fields that have a value. */
export function filled(profile: Profile): FieldName[] {
  return FIELDS.map((field) => field.name).filter((name) => Boolean(profile[name]));
}

/** Check the control digit of a Portuguese tax number. */
export function validTaxNumber(value: string): boolean {
  if (!/^[1-9]\d{8}$/.test(value)) {
    return false;
  }
  const sum = [...value.slice(0, 8)].reduce(
    (total, digit, index) => total + Number(digit) * (9 - index),
    0,
  );
  const rest = sum % 11;
  return Number(value[8]) === (rest < 2 ? 0 : 11 - rest);
}

const CHECKS: Partial<Record<FieldName, (value: string, profile: Profile) => string | null>> = {
  nationality: (value) =>
    /^[A-Z]{2}$/.test(value) ? null : "Usa as duas letras do país, como PT.",
  phone: (value) =>
    /^\+[1-9]\d{6,14}$/.test(value)
      ? null
      : "Escreve o número com o indicativo, como +351912345678.",
  tax_number: (value, profile) =>
    (profile.nationality ?? "PT") !== "PT" || validTaxNumber(value)
      ? null
      : "Este NIF não é válido. Confirma os algarismos.",
};

/** Tidy the values, as a form gives them. */
export function tidy(profile: Profile): Profile {
  const compact = new Set<FieldName>(["phone", "tax_number", "nationality"]);
  const entries = Object.entries(profile) as [FieldName, string][];
  const values = entries.map(
    ([name, value]) =>
      [name, compact.has(name) ? value.replaceAll(/\s/g, "") : value.trim()] as const,
  );
  return Object.fromEntries(
    values
      .filter(([, value]) => value)
      .map(([name, value]) => [name, name === "nationality" ? value.toUpperCase() : value]),
  );
}

/** Find values that a registration form would refuse. */
export function problems(profile: Profile): Partial<Record<FieldName, string>> {
  const found = filled(profile).map(
    (name) => [name, CHECKS[name]?.(profile[name] ?? "", profile) ?? null] as const,
  );
  return Object.fromEntries(found.filter(([, problem]) => problem));
}

const DAY = 86_400_000;
const NOTICE_DAYS = 30;

/** A document that ends soon or has ended. */
interface Expiry {
  name: FieldName;
  label: string;
  day: string;
  expired: boolean;
}

/** List documents that end within 30 days. */
export function expiring(profile: Profile, today: string): Expiry[] {
  const limit = new Date(Date.parse(today) + NOTICE_DAYS * DAY).toISOString().slice(0, 10);
  return (["license_expiry", "medical_expiry"] as const).flatMap((name) => {
    const day = profile[name];
    return day && day <= limit
      ? [{ name, label: fieldLabel(name), day, expired: day < today }]
      : [];
  });
}

/** Return the first day on which a document needs attention. */
export function remindFrom(profile: Profile): string | null {
  const days = [profile.license_expiry, profile.medical_expiry]
    .filter((day): day is string => Boolean(day))
    .sort();
  return days[0]
    ? new Date(Date.parse(days[0]) - NOTICE_DAYS * DAY).toISOString().slice(0, 10)
    : null;
}
