/** Drawing a timed test's paper from the bank and starting its clock. */

import { loadPool, shuffled } from "./bank";
import type { Index, Scope } from "./bank";
import { setAttempt } from "./store";
import type { Attempt } from "./store";

export type Part = { label: string; subject: string; group?: string; topics?: string[]; level?: number; count: number };
export type Paper = { slug: string; name: string; subject: string; minutes: number; parts: Part[] };

/**
 * Picks the questions, part by part, and keeps the paper in this browser as the running test.
 * Fails with a message when the bank cannot fill a part.
 */
export async function startPaper(index: Index, lang: string, paper: Paper): Promise<void> {
  const taken = new Set<string>();
  const sections: Attempt["sections"] = [];
  for (const part of paper.parts) {
    const scope: Scope = { subject: part.subject, group: part.group, topics: part.topics, level: part.level };
    let pool = (await loadPool(index, lang, scope, "mcq", 10)).filter((question) => !taken.has(question.uid));
    // A thin draw of topics can come up short: ask once more, for every topic the part covers.
    if (pool.length < part.count) pool = (await loadPool(index, lang, scope, "mcq", 1000)).filter((question) => !taken.has(question.uid));
    const picked = shuffled(pool).slice(0, part.count);
    if (picked.length < part.count) throw new Error(`There are not enough questions for "${part.label}" (${picked.length} of ${part.count}). Pick more topics or fewer questions.`);
    picked.forEach((question) => taken.add(question.uid));
    sections.push({ label: part.label, uids: picked.map((question) => question.uid) });
  }
  const now = Date.now();
  setAttempt({ id: now.toString(36), test: paper.slug, name: paper.name, subject: paper.subject, lang, startedAt: now, endsAt: now + paper.minutes * 60_000, sections, answers: {}, marked: [] });
}
