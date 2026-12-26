/**
 * The rules a question must keep, as the "Write questions" form applies them while someone
 * types. They are the same rules as tools/bank.py, which is what checks a pull request;
 * scripts/check-validator.mjs runs these over the whole bank so the two cannot drift apart
 * unnoticed. Change one, change the other.
 */

export type RawQuestion = {
  id: number;
  kind: string;
  difficulty: number;
  text: string;
  options?: string[];
  answer?: number | number[] | boolean;
  unit?: string;
  explanation: string;
};

const MAX_TEXT = 3000;
const MAX_OPTION = 500;
const MAX_EXPLANATION = 4000;
const MAX_UNIT = 20;
const FENCE = /```[a-z0-9+#-]*\n[\s\S]*?\n```/g;
const INLINE = /`[^`\n]+`/g;
const CATCH_ALL = /^((all|none) of (the above|these)|(both|either|neither) \(?[a-d]\)? (and|or|nor) \(?[a-d]\)?)\b/i;
const FIGURE = /\[\[fig\s+[^\]:]*:[^\]]*\]\]/g;
const OPENING = /\[\[\s*fig/gi;

/** The text with its code taken out: a dollar sign inside code is not a formula. */
export const withoutCode = (text: string) => text.replace(FENCE, " ").replace(INLINE, " ");

function textProblem(value: unknown, name: string, limit: number, required = true): string | null {
  if (typeof value !== "string") return `The ${name} must be text.`;
  const text = value.trim();
  if (required && !text) return `The ${name} is missing.`;
  if (text.length > limit) return `The ${name} is longer than ${limit} characters.`;
  const prose = withoutCode(text);
  if (prose.includes("```")) return `The ${name} has a code block that is not closed. Write three backticks and the language, the code on its own lines, then three backticks.`;
  if (prose.includes("`")) return `The ${name} has a backtick that is not closed.`;
  if ((prose.match(/\$/g) ?? []).length % 2) return `The ${name} has an unclosed $ formula. For money write "USD 40", not a dollar sign.`;
  if ((text.match(OPENING) ?? []).length !== (text.match(FIGURE) ?? []).length) return `A figure in the ${name} is not closed, or not written as [[fig W H: ...]].`;
  return null;
}

function optionsProblem(raw: unknown, least: number, most: number): string | null {
  if (!Array.isArray(raw) || raw.length < least || raw.length > most) {
    return least === most ? "A multiple-choice question needs exactly four options." : `This kind of question needs ${least} to ${most} options.`;
  }
  for (const option of raw) {
    if (typeof option !== "string" || !option.trim()) return "Every option must be filled in.";
    if (option.length > MAX_OPTION) return `An option is longer than ${MAX_OPTION} characters.`;
    const prose = withoutCode(option);
    if (prose.includes("`") || (prose.match(/\$/g) ?? []).length % 2) return "An option has an unclosed $ formula or backtick.";
    if (option.includes("```")) return "A block of code belongs in the question, not in an option. Use `inline code` in an option.";
    if (/\[\[\s*fig/i.test(option)) return "A figure belongs in the question, not in an option.";
    if (CATCH_ALL.test(option.trim())) return `"${option.trim()}" is not allowed as an option: each option must stand by itself.`;
  }
  // Two options that differ only by formula marks read the same; inside code a dollar sign is kept.
  const bare = new Set(
    raw.map((option: string) =>
      option
        .split(/(`[^`\n]+`)/)
        .map((part, at) => (at % 2 ? part : part.replace(/\$/g, "")))
        .join("")
        .split(/\s+/)
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
    ),
  );
  return bare.size !== raw.length ? "Two options read the same." : null;
}

/** What is wrong with a question, in words, or null when it keeps every rule. */
export function problemOf(item: RawQuestion): string | null {
  if (!Number.isInteger(item.id) || item.id < 1) return "The id must be a whole number from 1 up.";
  if (!["mcq", "multi", "tf", "num", "order", "qa"].includes(item.kind)) return "Unknown kind of question.";
  if (![1, 2, 3].includes(item.difficulty)) return "Pick a difficulty: 1, 2 or 3.";
  const problem = textProblem(item.text, "question", MAX_TEXT) ?? textProblem(item.explanation, item.kind === "qa" ? "model answer" : "explanation", MAX_EXPLANATION);
  if (problem) return problem;
  const { answer } = item;
  if (item.kind === "mcq") {
    const wrong = optionsProblem(item.options, 4, 4);
    if (wrong) return wrong;
    if (typeof answer !== "number" || ![0, 1, 2, 3].includes(answer)) return "Mark which option is right.";
  } else if (item.kind === "multi") {
    const wrong = optionsProblem(item.options, 4, 6);
    if (wrong) return wrong;
    const count = item.options?.length ?? 0;
    if (!Array.isArray(answer) || answer.some((place) => !Number.isInteger(place) || place < 0 || place >= count) || answer.some((place, at) => at > 0 && place <= answer[at - 1])) {
      return "Tick the right options.";
    }
    if (answer.length < 2 || answer.length >= count) return "A choose-all-that-apply question has at least two right options and at least one wrong one.";
  } else if (item.kind === "tf") {
    if (typeof answer !== "boolean") return "Say whether the statement is true or false.";
  } else if (item.kind === "num") {
    if (typeof answer !== "number" || !Number.isFinite(answer)) return "The answer must be a number.";
    const wrong = item.unit === undefined ? null : textProblem(item.unit, "unit", MAX_UNIT, false);
    if (wrong) return wrong;
  } else if (item.kind === "order") {
    const wrong = optionsProblem(item.options, 3, 6);
    if (wrong) return wrong;
  }
  if (["tf", "num", "qa"].includes(item.kind) && item.options !== undefined) return `A "${item.kind}" question has no options.`;
  if (["order", "qa"].includes(item.kind) && answer !== undefined) return `A "${item.kind}" question has no answer field.`;
  if (item.kind !== "num" && item.unit !== undefined) return "Only a type-the-number question has a unit.";
  return null;
}

const WORD = /[\p{L}\p{N}]+/gu;
const STOP = new Set(
  "the a an of in on at to is are was were be which what who whom whose that this these those for and or by with from as it its if then than into following correct statement given find value equal equals will would can could has have had not most about each does do how many much when where one two".split(" "),
);

/** The meaningful words of a piece of wording, for telling whether two questions ask the same thing. */
export function wordsOf(text: string): Set<string> {
  return new Set((text.toLowerCase().match(WORD) ?? []).filter((word) => word.length > 1 && !STOP.has(word)));
}

/** How alike two sets of words are, from 0 to 1. Short wordings only count when they are the same. */
export function closeness(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  if (a.size < 4 || b.size < 4) return shared === a.size && a.size === b.size && a.size > 0 ? 1 : 0;
  return shared / (a.size + b.size - shared);
}
