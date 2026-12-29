import { capitalize } from "./text";

// Les dates circulent en « AAAA-MM-JJ », sans fuseau.
export const MOMENTS = ["midi", "soir"] as const;
export type Moment = (typeof MOMENTS)[number];
export const MOMENT_LABELS: Record<Moment, string> = { midi: "Midi", soir: "Soir" };
export const MAX_DAYS = 31;

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(parse(iso)).replace(/(^|\s)1(?=\s|$)/, "$11er");

export const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parse(s).getTime()) && parse(s).toISOString().startsWith(s);

export function daysBetween(from: string, to: string): string[] {
  if (!isDate(from) || !isDate(to)) return [];
  const days: string[] = [];
  for (let d = parse(from); d <= parse(to) && days.length < MAX_DAYS; d.setUTCDate(d.getUTCDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

/** « Mercredi 23 » */
export const dayName = (iso: string) => capitalize(format(iso, { weekday: "long", day: "numeric" }));
/** « Mercredi 23 décembre » */
export const longDayName = (iso: string) => capitalize(format(iso, { weekday: "long", day: "numeric", month: "long" }));
/** « Mercredi 23, soir » */
export const slotName = (iso: string, moment: Moment) => `${dayName(iso)}, ${moment}`;

/** « 23 au 27 décembre », « 30 décembre au 2 janvier », « 24 décembre » */
export function dateRange(from: string, to: string): string {
  const end = format(to, { day: "numeric", month: "long" });
  if (from === to) return end;
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${format(from, sameMonth ? { day: "numeric" } : { day: "numeric", month: "long" })} au ${end}`;
}
