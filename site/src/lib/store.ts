/**
 * Everything the site remembers about the person using it: how each question
 * went the last time, what they saved, how much they did each day, and the
 * timed tests they sat. It lives in this browser only (localStorage). There is
 * no account and nothing is sent anywhere.
 */

import { useSyncExternalStore } from "react";

import type { Given } from "./bank";
import { dayKey } from "./format";

export type TestResult = {
  id: string;
  /** The test's slug in the catalog, or "custom" for one built by hand. */
  test: string;
  /** Its name and the subject whose colours it wears, kept with it so a result still reads after the catalog changes. */
  name?: string;
  subject?: string;
  lang: string;
  at: number; // when it was handed in, in milliseconds
  seconds: number; // time used
  sections: { label: string; uids: string[] }[];
  answers: Record<string, Given>; // uid -> what was given
};

export type Theme = "auto" | "light" | "dark";

export type Attempt = Omit<TestResult, "at" | "seconds"> & { startedAt: number; endsAt: number; marked: string[] };

type Store = {
  lang: string;
  theme: Theme;
  /** Which difficulty practice sets draw from: 0 is any. */
  level: number;
  /** How each question went the last time: 1 right (or "I knew this"), 0 wrong. */
  last: Record<string, 0 | 1>;
  saved: string[];
  /** Day -> [answers given, right]. */
  days: Record<string, [number, number]>;
  results: TestResult[];
  attempt: Attempt | null;
  /** Cards on a review schedule: uid -> [box, the day it is next due]. */
  cards: Record<string, [number, string]>;
  /** The daily challenge: day -> [right, out of]. */
  daily: Record<string, [number, number]>;
};

const KEY = "interview-commons.v1";
const EMPTY: Store = { lang: "en", theme: "auto", level: 0, last: {}, saved: [], days: {}, results: [], attempt: null, cards: {}, daily: {} };
/** Days until a card comes back, by box: a card known again moves up a box; one not known goes back to the first. */
const GAPS = [1, 3, 7, 14, 30, 60];
const KEPT_RESULTS = 30;

function read(): Store {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<Store>) };
  } catch {
    // storage is off, or what is in it cannot be read: start clean, and keep things for this visit only
  }
  return EMPTY;
}

let state = read();
const listeners = new Set<() => void>();

function set(next: Store): void {
  state = next;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // full or switched off: the page still works until it is closed
  }
  listeners.forEach((tell) => tell());
  globalThis.dispatchEvent?.(new Event("interview-commons:store"));
}

// Another tab of the site changed something: pick it up.
globalThis.addEventListener?.("storage", (event) => {
  if (event.key === KEY) {
    state = read();
    listeners.forEach((tell) => tell());
  }
});

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};

export const getStore = () => state;
export const useStore = () => useSyncExternalStore(subscribe, getStore);

/** One answer given: how it went, and one more on today's count. */
export function record(uid: string, right: boolean): void {
  const today = dayKey();
  const [answered, correct] = state.days[today] ?? [0, 0];
  set({
    ...state,
    last: { ...state.last, [uid]: right ? 1 : 0 },
    days: { ...state.days, [today]: [answered + 1, correct + (right ? 1 : 0)] },
  });
}

export function toggleSaved(uid: string): void {
  set({ ...state, saved: state.saved.includes(uid) ? state.saved.filter((item) => item !== uid) : [uid, ...state.saved] });
}

export const setLang = (lang: string) => set({ ...state, lang });
export const setTheme = (theme: Theme) => set({ ...state, theme });
export const setLevel = (level: number) => set({ ...state, level });

/** A card rated: it counts as an answer, and it is given the day it should come back. */
export function rateCard(uid: string, knew: boolean): void {
  const box = knew ? Math.min((state.cards[uid]?.[0] ?? -1) + 1, GAPS.length - 1) : 0;
  const due = knew ? dayKey(-GAPS[box]) : dayKey();
  record(uid, knew);
  set({ ...state, cards: { ...state.cards, [uid]: [box, due] } });
}

/** The cards due today or earlier, soonest first. `subject` keeps to one subject. */
export function dueCards(cards: Store["cards"], subject?: string): string[] {
  const today = dayKey();
  return Object.entries(cards)
    .filter(([uid, [, due]]) => due <= today && (!subject || uid.startsWith(`${subject}/`)))
    .sort((a, b) => a[1][1].localeCompare(b[1][1]))
    .map(([uid]) => uid);
}

export function recordDaily(day: string, right: number, outOf: number): void {
  if (!state.daily[day]) set({ ...state, daily: { ...state.daily, [day]: [right, outOf] } });
}

/** Everything kept here as text, for saving to a file; and the way back. */
export const exportStore = () => JSON.stringify({ app: "interview-commons", version: 1, saved: new Date().toISOString(), data: state }, null, 1);
export function importStore(text: string): boolean {
  try {
    const parsed = JSON.parse(text) as { app?: string; data?: Partial<Store> };
    if (parsed.app !== "interview-commons" || typeof parsed.data !== "object" || !parsed.data) return false;
    const data = parsed.data;
    if (typeof data.last !== "object" || typeof data.days !== "object" || !Array.isArray(data.saved)) return false;
    set({ ...EMPTY, ...data, attempt: null });
    return true;
  } catch {
    return false;
  }
}
export const setAttempt = (attempt: Attempt | null) => set({ ...state, attempt });

/** A test handed in: it is kept with its answers, and every answer given counts as practice too. */
export function finishAttempt(attempt: Attempt, right: (uid: string, given: Given) => boolean): TestResult {
  const now = Date.now();
  const result: TestResult = {
    id: attempt.id,
    test: attempt.test,
    name: attempt.name,
    subject: attempt.subject,
    lang: attempt.lang,
    at: now,
    seconds: Math.round((Math.min(now, attempt.endsAt) - attempt.startedAt) / 1000),
    sections: attempt.sections,
    answers: attempt.answers,
  };
  const last = { ...state.last };
  const today = dayKey();
  let [answered, correct] = state.days[today] ?? [0, 0];
  for (const [uid, given] of Object.entries(attempt.answers)) {
    const went = right(uid, given);
    last[uid] = went ? 1 : 0;
    answered += 1;
    correct += went ? 1 : 0;
  }
  set({
    ...state,
    attempt: null,
    last,
    days: { ...state.days, [today]: [answered, correct] },
    results: [result, ...state.results.filter((item) => item.id !== result.id)].slice(0, KEPT_RESULTS),
  });
  return result;
}

/** Days in a row with at least one answer, counted back from today (or from yesterday, if today is still empty). */
export function streakOf(days: Store["days"]): { streak: number; today: boolean } {
  const today = (days[dayKey()]?.[0] ?? 0) > 0;
  let streak = 0;
  for (let back = today ? 0 : 1; (days[dayKey(back)]?.[0] ?? 0) > 0; back++) streak++;
  return { streak, today };
}

export function forgetEverything(): void {
  set({ ...EMPTY, lang: state.lang, theme: state.theme });
}
