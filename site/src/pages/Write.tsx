/**
 * Write questions on the site: pick where they go, fill in a form for each
 * question, and the page builds the file in the bank's format, checks it by
 * the bank's rules as you type, and opens GitHub's "new file" page with it
 * filled in. Nothing is sent anywhere by this page itself: the draft is kept
 * in this browser until it is handed to GitHub.
 */

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { GoIcon } from "../components/Motion";
import { Explanation, QuestionBlock } from "../components/QuestionBlock";
import { Rich } from "../components/Rich";
import { Load } from "../components/States";
import { loadSearch, loadTopic } from "../lib/bank";
import type { Found, Index, Kind, Question } from "../lib/bank";
import { REPO } from "../lib/brand";
import { useBank, useLoad, useTitle } from "../lib/hooks";
import { closeness, problemOf, wordsOf } from "../lib/validate";
import type { RawQuestion } from "../lib/validate";

const FULL = 10; // a file is ten questions
const KEY = "interview-commons.writer.v1";
const LONGEST_LINK = 6500; // past this GitHub may refuse the address, so the file is copied instead

const KINDS: { key: Kind; label: string; about: string }[] = [
  { key: "mcq", label: "Multiple choice", about: "Four options, one right." },
  { key: "multi", label: "Choose all", about: "Four to six options, two or more right." },
  { key: "tf", label: "True or false", about: "One statement." },
  { key: "num", label: "Type the number", about: "One exact number." },
  { key: "order", label: "Put in order", about: "Three to six items, one right order." },
  { key: "qa", label: "Interview card", about: "A question and a model answer." },
];

type Draft = {
  difficulty: number;
  text: string;
  options: string[];
  right: number; // mcq: the right option
  rights: number[]; // multi: the right options
  truth: boolean | null;
  number: string;
  unit: string;
  explanation: string;
};
type Saved = { subject: string; topic: string; kind: Kind; name: string; items: Draft[]; draft: Draft; editing: number | null };

const blank = (kind: Kind): Draft => ({
  difficulty: 2,
  text: "",
  options: kind === "mcq" || kind === "multi" ? ["", "", "", ""] : kind === "order" ? ["", "", ""] : [],
  right: -1,
  rights: [],
  truth: null,
  number: "",
  unit: "",
  explanation: "",
});

/** The draft as a question in the bank's format, with its fields in the bank's order. */
function toQuestion(draft: Draft, kind: Kind, id: number): RawQuestion {
  const item: RawQuestion = { id, kind, difficulty: draft.difficulty, text: draft.text.trim(), explanation: "" };
  const options = draft.options.map((option) => option.trim());
  if (kind === "mcq") Object.assign(item, { options, answer: draft.right });
  if (kind === "multi") Object.assign(item, { options, answer: [...draft.rights].sort((a, b) => a - b) });
  if (kind === "tf") Object.assign(item, { answer: draft.truth ?? undefined });
  if (kind === "num") {
    const typed = draft.number.replace(/[\s,]/g, "");
    Object.assign(item, { answer: typed !== "" && /^[-+]?(\d+\.?\d*|\.\d+)$/.test(typed) ? Number(typed) : undefined });
    if (draft.unit.trim()) item.unit = draft.unit.trim();
  }
  if (kind === "order") item.options = options;
  // `explanation` is set last so it comes last in the file, as it does throughout the bank.
  delete (item as Partial<RawQuestion>).explanation;
  item.explanation = draft.explanation.trim();
  return item;
}

function load(): Partial<Saved> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "{}") as Partial<Saved>;
  } catch {
    return {};
  }
}

export function Write() {
  const bank = useBank();
  useTitle("Write questions");
  return (
    <>
      <header className="head">
        <h1>Write questions</h1>
        <p className="lead">Fill in the form and this page builds the file. You finish on GitHub with two clicks. No setup, nothing to install.</p>
      </header>
      <Load from={bank} rows={5}>
        {(index) => <Writer index={index} />}
      </Load>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="wfield">
      <span className="wfield__label">{label}</span>
      {children}
      {hint && <span className="wfield__hint">{hint}</span>}
    </label>
  );
}

function Writer({ index }: { index: Index }) {
  // A link can open the form on a topic and a kind (#/write?subject=sql&topic=schema-design&kind=tf),
  // as the starter issues do. Work already under way is never thrown away for it.
  const [params] = useSearchParams();
  const kept = useMemo(() => {
    const saved = load();
    if (saved.items?.length) return saved;
    const kind = KINDS.find((item) => item.key === params.get("kind"))?.key;
    return { ...saved, subject: params.get("subject") ?? saved.subject, topic: params.get("topic") ?? saved.topic, ...(kind ? { kind, draft: blank(kind) } : {}) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [subject, setSubject] = useState(kept.subject && index.subjects.some((item) => item.slug === kept.subject) ? kept.subject : index.subjects[0].slug);
  const subjectNow = index.subjects.find((item) => item.slug === subject) ?? index.subjects[0];
  const [topic, setTopic] = useState(kept.topic && subjectNow.topics.some((item) => item.slug === kept.topic) ? kept.topic : subjectNow.topics[0].slug);
  const [kind, setKind] = useState<Kind>(kept.kind ?? "mcq");
  const [name, setName] = useState(kept.name ?? "");
  const [items, setItems] = useState<Draft[]>(kept.items ?? []);
  const [draft, setDraft] = useState<Draft>(kept.draft ?? blank(kept.kind ?? "mcq"));
  const [editing, setEditing] = useState<number | null>(kept.editing ?? null);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  // The work is kept as it is typed, so a closed tab loses nothing.
  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify({ subject, topic, kind, name, items, draft, editing } satisfies Saved));
    } catch {
      // storage is off: the work lasts as long as the page
    }
  }, [subject, topic, kind, name, items, draft, editing]);

  const topicNow = subjectNow.topics.find((item) => item.slug === topic) ?? subjectNow.topics[0];
  const user = name.trim().toLowerCase().replace(/^@/, "").replace(/[^a-z0-9-]/g, "");
  const existing = useLoad(() => loadTopic(index, "en", subject, topicNow.slug), [index, subject, topicNow.slug]);
  const search = useLoad(() => loadSearch("en"), []);

  // This person's next file in the topic: ada-01, then ada-02 ...
  const batch = useMemo(() => {
    const taken = (existing.data ?? []).map((question) => new RegExp(`^${user}-(\\d+)$`).exec(question.file)?.[1]).filter(Boolean).map(Number);
    return String(Math.max(0, ...taken) + 1).padStart(2, "0");
  }, [existing.data, user]);
  const fileName = `${user || "your-github-name"}-${batch}.json`;
  const path = `questions/en/${subject}/${topicNow.slug}/${fileName}`;

  const questions = items.map((item, at) => toQuestion(item, kind, at + 1));
  const file = `${JSON.stringify(questions, null, 2)}\n`;
  const now = toQuestion(draft, kind, (editing ?? items.length) + 1);
  const started = draft.text.trim() !== "" || draft.explanation.trim() !== "" || draft.options.some((option) => option.trim() !== "");

  // Questions already in the bank that ask nearly the same thing as one written here.
  const sameSubject = useMemo(() => (search.data ?? []).filter((row) => row[0] === subject).map((row) => [row, wordsOf(row[5])] as [Found, Set<string>]), [search.data, subject]);
  const twin = (text: string): Found | undefined => {
    const mine = wordsOf(text.slice(0, 150));
    return sameSubject.find(([, words]) => closeness(mine, words) >= 0.72)?.[0];
  };

  const set = (change: Partial<Draft>) => {
    setDraft((before) => ({ ...before, ...change }));
    setError(undefined);
  };
  const setOption = (at: number, value: string) => set({ options: draft.options.map((option, place) => (place === at ? value : option)) });
  const dropOption = (at: number) =>
    set({
      options: draft.options.filter((_, place) => place !== at),
      rights: draft.rights.filter((place) => place !== at).map((place) => (place > at ? place - 1 : place)),
    });

  const add = () => {
    const problem =
      problemOf(now) ??
      (items.some((item, at) => at !== editing && item.text.trim().toLowerCase() === draft.text.trim().toLowerCase()) ? "You have already written this question in this file." : null);
    if (problem) return setError(problem);
    setItems((before) => (editing === null ? [...before, draft] : before.map((item, at) => (at === editing ? draft : item))));
    setDraft(blank(kind));
    setEditing(null);
    setError(undefined);
    setNote(undefined);
    document.getElementById("writer-form")?.scrollIntoView({ block: "start" });
  };
  const edit = (at: number) => {
    setDraft(items[at]);
    setEditing(at);
    setError(undefined);
    document.getElementById("writer-form")?.scrollIntoView({ block: "start" });
  };
  const remove = (at: number) => {
    setItems((before) => before.filter((_, place) => place !== at));
    if (editing !== null) {
      setEditing(null);
      setDraft(blank(kind));
    }
  };
  const changeKind = (next: Kind) => {
    setKind(next);
    setDraft(blank(next));
    setEditing(null);
    setError(undefined);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(file);
      return true;
    } catch {
      return false;
    }
  };
  const open = async () => {
    const base = `${REPO}/new/main/questions/en/${subject}/${topicNow.slug}?filename=${encodeURIComponent(fileName)}`;
    const whole = `${base}&value=${encodeURIComponent(file)}`;
    if (whole.length <= LONGEST_LINK) {
      window.open(whole, "_blank", "noopener");
      setNote("GitHub opened in a new tab with your file filled in.");
    } else {
      const copied = await copy();
      window.open(base, "_blank", "noopener");
      setNote(copied ? "Your file is too long to pass in a link, so it has been copied: paste it into the big box on the GitHub page." : "Your file is too long to pass in a link. Copy it from the box below and paste it into the big box on the GitHub page.");
    }
  };
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const startOver = () => {
    setItems([]);
    setDraft(blank(kind));
    setEditing(null);
    setNote(undefined);
  };

  const spread = kind === "mcq" ? [0, 1, 2, 3].map((place) => items.filter((item) => item.right === place).length) : [];
  const lopsided = kind === "mcq" && items.length >= 8 && Math.max(...spread) > items.length / 2;
  const truths = items.filter((item) => item.truth === true).length;
  const ready = items.length >= FULL && user !== "";
  const preview = { ...now, uid: "", subject, topic: topicNow.slug, topicName: topicNow.name, file: "", options: now.options ?? [], answer: now.answer ?? null } as Question;
  const shown = started && !problemOf(now);

  return (
    <div className="writer" data-exam={subject}>
      <section className="opens">
        <h2>1. Where they go</h2>
        <div className="writer__grid">
          <Field label="Subject">
            <select
              className="input"
              value={subject}
              onChange={(event) => {
                setSubject(event.target.value);
                setTopic(index.subjects.find((item) => item.slug === event.target.value)?.topics[0].slug ?? "");
              }}
            >
              {index.subjects.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Topic" hint={`The bank has ${(topicNow.mcq.en ?? 0) + (topicNow.qa.en ?? 0)} on this topic so far.`}>
            <select className="input" value={topicNow.slug} onChange={(event) => setTopic(event.target.value)}>
              {subjectNow.topics.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Your GitHub name" hint="It names your file, and puts you on the contributors list.">
            <input className="input" type="text" autoComplete="off" spellCheck={false} placeholder="ada-lovelace" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
        </div>
        <fieldset className="choice writer__kinds">
          <legend>Kind of question{items.length > 0 && " (a file holds one kind: remove your questions to change it)"}</legend>
          <div className="seg">
            {KINDS.map((item) => (
              <button key={item.key} type="button" aria-pressed={kind === item.key} disabled={items.length > 0 && kind !== item.key} title={item.about} onClick={() => changeKind(item.key)}>
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="opens" id="writer-form">
        <h2>
          2. {editing === null ? `Question ${items.length + 1}${items.length < FULL ? ` of ${FULL}` : ""}` : `Changing question ${editing + 1}`}
        </h2>
        <p>
          Write it yourself, for readers anywhere in the world: no copied wording, no local currency or place names.{" "}
          <a href={`${REPO}/blob/main/questions/FORMAT.md`} target="_blank" rel="noreferrer">
            Formulas, code and tables
          </a>{" "}
          work here as they do in the bank.
        </p>
        <div className="writer__form">
          <Field label={kind === "tf" ? "The statement" : "The question"} hint="For code, put it between a line of ```python and a line of ```. A few words of code go between `backticks`.">
            <textarea className="input" rows={4} value={draft.text} onChange={(event) => set({ text: event.target.value })} />
          </Field>

          {(kind === "mcq" || kind === "multi" || kind === "order") && (
            <fieldset className="choice">
              <legend>{kind === "order" ? "The items, in the RIGHT order (the site shuffles them)" : kind === "multi" ? "The options: tick every right one" : "The options: mark the right one"}</legend>
              <ul className="writer__options">
                {draft.options.map((option, at) => (
                  <li key={at}>
                    {kind === "mcq" && <input type="radio" name="right" aria-label={`Option ${at + 1} is the right one`} checked={draft.right === at} onChange={() => set({ right: at })} />}
                    {kind === "multi" && (
                      <input
                        type="checkbox"
                        aria-label={`Option ${at + 1} is right`}
                        checked={draft.rights.includes(at)}
                        onChange={() => set({ rights: draft.rights.includes(at) ? draft.rights.filter((place) => place !== at) : [...draft.rights, at] })}
                      />
                    )}
                    {kind === "order" && <span className="orderitem__place">{at + 1}</span>}
                    <input className="input" type="text" aria-label={`${kind === "order" ? "Item" : "Option"} ${at + 1}`} placeholder={`${kind === "order" ? "Item" : "Option"} ${at + 1}`} value={option} onChange={(event) => setOption(at, event.target.value)} />
                    {kind !== "mcq" && draft.options.length > (kind === "order" ? 3 : 4) && (
                      <button type="button" className="linkbtn" onClick={() => dropOption(at)}>
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {kind !== "mcq" && draft.options.length < 6 && (
                <button type="button" className="linkbtn" onClick={() => set({ options: [...draft.options, ""] })}>
                  Add another
                </button>
              )}
            </fieldset>
          )}

          {kind === "tf" && (
            <fieldset className="choice">
              <legend>The statement is</legend>
              <div className="seg">
                <button type="button" aria-pressed={draft.truth === true} onClick={() => set({ truth: true })}>
                  True
                </button>
                <button type="button" aria-pressed={draft.truth === false} onClick={() => set({ truth: false })}>
                  False
                </button>
              </div>
            </fieldset>
          )}

          {kind === "num" && (
            <div className="writer__grid">
              <Field label="The right number" hint="Say in the question what form it takes: a whole number, two decimal places, percent.">
                <input className="input" type="text" inputMode="decimal" autoComplete="off" value={draft.number} onChange={(event) => set({ number: event.target.value })} />
              </Field>
              <Field label="Unit (optional)" hint="Shown beside the box: km, hosts, ms.">
                <input className="input" type="text" autoComplete="off" maxLength={20} value={draft.unit} onChange={(event) => set({ unit: event.target.value })} />
              </Field>
            </div>
          )}

          <Field label={kind === "qa" ? "A model answer" : "Why that is right"} hint={kind === "qa" ? "Four to seven sentences someone could say aloud." : "One to three sentences. Show the working for anything calculated."}>
            <textarea className="input" rows={kind === "qa" ? 6 : 3} value={draft.explanation} onChange={(event) => set({ explanation: event.target.value })} />
          </Field>

          <fieldset className="choice">
            <legend>Difficulty</legend>
            <div className="seg">
              {["Easy", "Medium", "Hard"].map((label, at) => (
                <button key={label} type="button" aria-pressed={draft.difficulty === at + 1} onClick={() => set({ difficulty: at + 1 })}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          {error && (
            <p className="help help--error" role="alert">
              {error}
            </p>
          )}
          <div className="head__actions">
            <button type="button" className="btn" onClick={add}>
              {editing === null ? "Add this question" : "Save the change"}
            </button>
            {editing !== null && (
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => {
                  setEditing(null);
                  setDraft(blank(kind));
                  setError(undefined);
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {shown && (
          <div className="writer__preview">
            <h3>How it will look, answered</h3>
            {kind === "qa" ? (
              <article className="card__face">
                <div className="card__question">
                  <Rich text={preview.text} />
                </div>
                <div className="well card__answer">
                  <h3>A model answer</h3>
                  <div className="well__text">
                    <Rich text={preview.explanation} />
                  </div>
                </div>
              </article>
            ) : (
              <QuestionBlock
                key={JSON.stringify(now)}
                question={preview}
                order={preview.options.map((_, at) => at)}
                given={kind === "num" ? String(now.answer) : kind === "order" ? preview.options.map((_, at) => at) : (now.answer ?? null)}
                reveal
                label={topicNow.name}
              >
                <Explanation text={preview.explanation} />
              </QuestionBlock>
            )}
          </div>
        )}
      </section>

      <section className="opens">
        <h2>
          3. Your file <span className="exam-h2__count">{items.length} of {FULL}</span>
        </h2>
        {items.length === 0 ? (
          <p>Your questions appear here as you add them. They are kept in this browser, so you can come back and finish later.</p>
        ) : (
          <>
            <ol className="rows writer__list">
              {items.map((item, at) => {
                const close = twin(item.text);
                return (
                  <li key={at}>
                    <div className="row">
                      <span className="row__title row__title--small clip">
                        {at + 1}. {item.text}
                      </span>
                      {close && (
                        <span className="row__text writer__warn">
                          Close to one in the bank:{" "}
                          <Link to={`/q/${close[0]}/${close[1]}/${close[2]}/${close[3]}`} target="_blank">
                            {close[5].slice(0, 70)}
                          </Link>
                          . If it asks the same thing, replace yours.
                        </span>
                      )}
                      <span className="row__side">
                        <button type="button" className="linkbtn" onClick={() => edit(at)}>
                          Change
                        </button>
                        <button type="button" className="linkbtn" onClick={() => remove(at)}>
                          Remove
                        </button>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
            {lopsided && (
              <p className="pass pass--quiet" role="note">
                The right answer sits in the same place too often (A {spread[0]}, B {spread[1]}, C {spread[2]}, D {spread[3]}). Change a few questions so it is spread over the four places.
              </p>
            )}
            {kind === "tf" && items.length >= 8 && (truths < items.length * 0.3 || truths > items.length * 0.7) && (
              <p className="pass pass--quiet" role="note">
                {truths} of your {items.length} statements are true. Aim for about half true and half false.
              </p>
            )}
          </>
        )}

        <div className="writer__send">
          <p className="writer__path">
            <code>{path}</code>
          </p>
          <div className="paper__actions">
            <button type="button" className="btn paper__start" disabled={!ready} onClick={() => void open()}>
              {items.length < FULL ? `Write ${FULL - items.length} more to send` : user ? "Open it on GitHub" : "Add your GitHub name above"}
              <GoIcon />
            </button>
            {items.length > 0 && (
              <>
                <button type="button" className="linkbtn" onClick={() => void copy().then((done) => setNote(done ? "The file is copied." : "Could not copy: select it in the box below."))}>
                  Copy the file
                </button>
                <button type="button" className="linkbtn" onClick={download}>
                  Download it
                </button>
                <button type="button" className="linkbtn" onClick={startOver}>
                  Start over
                </button>
              </>
            )}
          </div>
          {note && (
            <p className="help" role="status">
              {note}
            </p>
          )}
          <ol className="writer__steps">
            <li>GitHub opens with your file's name filled in, and its contents too when they fit in a link. A longer file is copied for you instead: paste it into the big box. Sign in if GitHub asks (an account is free).</li>
            <li>Press <strong>Commit changes</strong>, then <strong>Propose changes</strong>: GitHub makes your own copy of the project for you.</li>
            <li>Press <strong>Create pull request</strong>. Checks run by themselves and say if anything needs fixing.</li>
          </ol>
          {items.length > 0 && (
            <details className="writer__file">
              <summary>See the file</summary>
              <pre className="codebox">
                <code className="codebox__code">{file}</code>
              </pre>
            </details>
          )}
        </div>
      </section>
    </div>
  );
}
