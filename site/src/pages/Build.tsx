/**
 * Build your own timed test: pick subjects (and topics, if you like), how many
 * questions, how long, and how hard. The paper is drawn from the bank when it
 * starts, like any other timed test.
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { GoIcon, SubjectGlyph } from "../components/Motion";
import { Load } from "../components/States";
import type { Index } from "../lib/bank";
import { clock, plural } from "../lib/format";
import { useBank, useLang, useTitle } from "../lib/hooks";
import { useStore } from "../lib/store";
import { startPaper } from "../lib/tests";
import type { Part } from "../lib/tests";

const SIZES = [10, 20, 30, 50];
const LEVELS = [
  { key: 0, label: "Any" },
  { key: 1, label: "Easy" },
  { key: 2, label: "Medium" },
  { key: 3, label: "Hard" },
];

export function Build() {
  const bank = useBank();
  useTitle("Build a test");
  return (
    <>
      <header className="head">
        <h1>Build a test</h1>
        <p className="lead">Pick what goes on the paper. It is drawn fresh from the bank when you start.</p>
      </header>
      <Load from={bank} rows={5}>
        {(index) => <Builder index={index} />}
      </Load>
    </>
  );
}

function Builder({ index }: { index: Index }) {
  const lang = useLang();
  const navigate = useNavigate();
  const { attempt } = useStore();
  const subjects = index.subjects.filter((subject) => subject.topics.some((topic) => (topic.mcq[lang] ?? 0) > 0));
  const [picked, setPicked] = useState<Record<string, string[]>>({}); // subject -> its chosen topics; an empty list is the whole subject
  const [size, setSize] = useState(20);
  const [minutes, setMinutes] = useState(25);
  const [level, setLevel] = useState(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const chosen = subjects.filter((subject) => picked[subject.slug]);
  const running = attempt && attempt.endsAt > Date.now() ? attempt : null;

  const toggleSubject = (slug: string) =>
    setPicked((before) => {
      const after = { ...before };
      if (after[slug]) delete after[slug];
      else after[slug] = [];
      return after;
    });
  const toggleTopic = (slug: string, topic: string) =>
    setPicked((before) => {
      const list = before[slug] ?? [];
      return { ...before, [slug]: list.includes(topic) ? list.filter((item) => item !== topic) : [...list, topic] };
    });

  const start = async () => {
    setStarting(true);
    setError(undefined);
    try {
      // The questions are shared out evenly over the chosen subjects; the first ones take the remainder.
      const parts: Part[] = chosen.map((subject, at) => ({
        label: subject.name,
        subject: subject.slug,
        topics: picked[subject.slug],
        level: level || undefined,
        count: Math.floor(size / chosen.length) + (at < size % chosen.length ? 1 : 0),
      }));
      await startPaper(index, lang, {
        slug: "custom",
        name: chosen.length === 1 ? `${chosen[0].name} test` : "My test",
        subject: chosen.length === 1 ? chosen[0].slug : "",
        minutes,
        parts: parts.filter((part) => part.count > 0),
      });
      navigate("/attempt");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
      setStarting(false);
    }
  };

  return (
    <div className="builder">
      <section className="opens">
        <h2>1. What is on it</h2>
        <p>Tick one or more subjects. Open a subject to keep it to some of its topics.</p>
        <ul className="rows builder__subjects">
          {subjects.map((subject) => {
            const on = !!picked[subject.slug];
            const topics = subject.topics.filter((topic) => (topic.mcq[lang] ?? 0) > 0);
            const total = topics.reduce((sum, topic) => sum + (topic.mcq[lang] ?? 0), 0);
            return (
              <li key={subject.slug} className="exam-subject" data-exam={subject.slug}>
                <label className={on ? "row row--lead pickrow is-on" : "row row--lead pickrow"}>
                  <span className="row__lead row__icon" aria-hidden="true">
                    <SubjectGlyph subject={subject.slug} />
                  </span>
                  <span className="row__title row__title--small">{subject.name}</span>
                  <span className="row__text">
                    {on && picked[subject.slug].length ? `${plural(picked[subject.slug].length, "topic")} chosen` : plural(total, "question")}
                  </span>
                  <span className="row__side">
                    <input type="checkbox" className="pickrow__box" checked={on} onChange={() => toggleSubject(subject.slug)} />
                  </span>
                </label>
                {on && topics.length > 1 && (
                  <details className="topics">
                    <summary>
                      <span>{picked[subject.slug].length ? "Change the topics" : "All topics. Pick some instead"}</span>
                      <svg className="topics__chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        <path d="m4 6 4 4 4-4" />
                      </svg>
                    </summary>
                    <ul>
                      {topics.map((topic) => {
                        const ticked = picked[subject.slug].includes(topic.slug);
                        return (
                          <li key={topic.slug}>
                            <button type="button" className={ticked ? "btn btn--small" : "btn btn--quiet btn--small"} aria-pressed={ticked} onClick={() => toggleTopic(subject.slug, topic.slug)}>
                              {topic.name}
                              <span className="topics__n">{topic.mcq[lang]}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="opens">
        <h2>2. How long and how hard</h2>
        <div className="builder__choices">
          <fieldset className="choice">
            <legend>Questions</legend>
            <div className="seg">
              {SIZES.map((count) => (
                <button key={count} type="button" aria-pressed={size === count} onClick={() => (setSize(count), setMinutes(Math.round(count * 1.25)))}>
                  {count}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="choice">
            <legend>Minutes</legend>
            <div className="seg">
              {[Math.round(size * 0.75), Math.round(size * 1.25), size * 2].map((value) => (
                <button key={value} type="button" aria-pressed={minutes === value} onClick={() => setMinutes(value)}>
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="choice">
            <legend>Difficulty</legend>
            <div className="seg">
              {LEVELS.map((item) => (
                <button key={item.key} type="button" aria-pressed={level === item.key} onClick={() => setLevel(item.key)}>
                  {item.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="opens">
        {running && (
          <p className="pass pass--quiet" role="note">
            {running.name ?? "A test"} is still running with {clock((running.endsAt - Date.now()) / 1000)} left. Starting a new one ends it without a result.{" "}
            <Link to="/attempt">Carry on with it</Link>
          </p>
        )}
        <div className="paper__actions">
          <button type="button" className="btn paper__start" disabled={!chosen.length || starting} aria-busy={starting} onClick={() => void start()}>
            {chosen.length ? `Start: ${plural(size, "question")}, ${plural(minutes, "minute")}` : "Tick a subject to start"}
            <GoIcon />
          </button>
        </div>
        {error && <p className="help help--error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
