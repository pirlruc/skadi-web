/** Dates, distances, times, and prices as people in Portugal write them. */

const ZONE = "Europe/Lisbon";
const day = new Intl.DateTimeFormat("pt-PT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});
const weekday = new Intl.DateTimeFormat("pt-PT", { weekday: "short", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("pt-PT", { month: "long", year: "numeric", timeZone: "UTC" });
const moment = new Intl.DateTimeFormat("pt-PT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: ZONE,
});
const lisbonDay = new Intl.DateTimeFormat("sv-SE", { timeZone: ZONE });
const euros = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const decimal = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0 });

/** Write a day, such as 20/01/2027. */
export function formatDay(iso: string): string {
  return day.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

/** Write a race day with its weekday, because most people race only on some days. */
export function formatRaceDay(iso: string): string {
  return `${weekday.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)).replace(".", "")}, ${formatDay(iso)}`;
}

/** Write a month, such as janeiro de 2027. */
export function formatMonth(iso: string): string {
  return month.format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));
}

/** Write an instant in Lisbon time. */
export function formatMoment(iso: string): string {
  return moment.format(new Date(iso)).replace(",", "");
}

/** Return the current day in Lisbon, as the API writes days. */
export function today(now = new Date()): string {
  return lisbonDay.format(now);
}

/** Tell whether an instant is over. */
export function isOver(iso: string | null | undefined, now = Date.now()): boolean {
  return Boolean(iso) && Date.parse(iso ?? "") < now;
}

/** Write an amount in cents, or a dash when there is none. */
export function formatCents(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? "—" : euros.format(cents / 100);
}

/** Write kilometres. */
export function formatKm(km: number): string {
  return `${decimal.format(km)} km`;
}

/** Write metres. */
export function formatMetres(metres: number): string {
  return `${whole.format(metres)} m`;
}

/** Write a number with at most one decimal place. */
export function formatNumber(value: number): string {
  return decimal.format(value);
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

/** Write a race time, such as 1:09:05. */
export function formatTime(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 3600)}:${two(Math.floor(total / 60) % 60)}:${two(total % 60)}`;
}

/** Write a pace in minutes for each kilometre. */
export function formatPace(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}:${two(total % 60)} /km`;
}

/** Read a race time: h:mm:ss or mm:ss, also with fractions of a second. */
export function parseTime(text: string): number | null {
  const match = /^(?:(\d{1,3})[:h](?=[0-5]?\d[:m']))?(\d{1,3})[:m']([0-5]\d)(?:[.,]\d+)?s?"?$/.exec(
    text.trim(),
  );
  const [hours, minutes, seconds] = [match?.[1], match?.[2], match?.[3]].map((part) =>
    Number(part ?? 0),
  ) as [number, number, number];
  return hours * 3600 + minutes * 60 + seconds || null;
}

/** Write a date and time for an input of the type `datetime-local`, in Lisbon time. */
export function toLocalInput(iso: string): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: ZONE,
  }).format(new Date(iso));
  return parts.replace(" ", "T");
}

/** Read the Lisbon time of an input of the type `datetime-local`. */
export function fromLocalInput(local: string): string | null {
  // Some browsers read a date out of almost any text, also out of an empty one.
  const guess = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)
    ? Date.parse(`${local}:00Z`)
    : Number.NaN;
  if (Number.isNaN(guess)) {
    return null;
  }
  // Lisbon is at most one hour ahead of UTC.
  const match = [0, 3_600_000]
    .map((shift) => new Date(guess - shift))
    .find((date) => toLocalInput(date.toISOString()) === local);
  return (match ?? new Date(guess)).toISOString();
}
