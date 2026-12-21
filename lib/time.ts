// All lesson times are entered and shown in Greek time, whatever the server's clock is.
export const TZ = "Europe/Athens";

function tzOffsetMs(dt: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(dt);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(dt.getTime() / 1000) * 1000;
}

/** "2026-12-22" + "17:30" in Greek time → UTC Date (handles summer/winter time). */
export function athensToUtc(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let t = wall;
  for (let i = 0; i < 3; i++) t = wall - tzOffsetMs(new Date(t));
  return new Date(t);
}

/** Day of week (0 = Sunday) of a "YYYY-MM-DD" date. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" of an instant, in Greek time (for grouping by day). */
export function dayKey(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
}

export function todayAthens(): string {
  return dayKey(new Date());
}

export function fmtDay(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("el-GR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
}

export function fmtTime(iso: string | Date): string {
  return new Date(iso).toLocaleTimeString("el-GR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
}

export function fmtDateTime(iso: string | Date): string {
  return `${new Date(iso).toLocaleDateString("el-GR", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric" })} ${fmtTime(iso)}`;
}

export const WEEKDAYS = [
  { n: 1, label: "Δευ" },
  { n: 2, label: "Τρί" },
  { n: 3, label: "Τετ" },
  { n: 4, label: "Πέμ" },
  { n: 5, label: "Παρ" },
  { n: 6, label: "Σάβ" },
  { n: 0, label: "Κυρ" },
];
