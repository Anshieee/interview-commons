/** Small pieces of wording used on more than one screen. */

export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count.toLocaleString("en")} ${count === 1 ? word : many}`;
}

/** 754 seconds as "12:34"; an hour or more as "1:02:34". */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function percent(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%";
}

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });

export const dayMonth = (ms: number) => DAY_MONTH.format(new Date(ms));
export const weekday = (isoDate: string) => WEEKDAY.format(new Date(`${isoDate}T00:00:00Z`));

/** Today, or a day some days back, as the device's own calendar has it: "2027-01-31". */
export function dayKey(back = 0): string {
  const day = new Date();
  day.setDate(day.getDate() - back);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

export const LETTERS = ["A", "B", "C", "D", "E", "F"];
export const IN_ORDER = [0, 1, 2, 3];
