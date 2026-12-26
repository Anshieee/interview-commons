/** Progress: the figures, the last fourteen days, each subject, and every timed test sat. All of it from this browser. */

import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";

import { CountText, CountUp, Flame, Ring } from "../components/Motion";
import { Empty, Load } from "../components/States";
import { subjectOf } from "../lib/bank";
import { dayKey, percent, plural, weekday } from "../lib/format";
import { useBank, useLang, useTitle } from "../lib/hooks";
import { exportStore, forgetEverything, importStore, streakOf, useStore } from "../lib/store";
import { countOf } from "./Home";
import { ResultRows } from "./Test";

export function Progress() {
  const bank = useBank();
  const lang = useLang();
  const { last, days, results } = useStore();
  const answered = Object.values(days).reduce((sum, [count]) => sum + count, 0);
  const correct = Object.values(days).reduce((sum, [, right]) => sum + right, 0);
  const forget = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<string>();
  useTitle("Progress");

  const save = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([exportStore()], { type: "application/json" }));
    link.download = `interview-commons-progress-${dayKey()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    setNote("Saved to your downloads.");
  };
  const restore = async (file: File | undefined) => {
    if (!file) return;
    setNote(importStore(await file.text()) ? "Progress restored from the file." : "That file is not a progress file from this site.");
    if (picker.current) picker.current.value = "";
  };
  const backup = (
    <section className="opens">
      <h2>Back up or move your progress</h2>
      <p>Your progress lives in this browser only. Save it to a file to keep a copy, or to carry it to another browser or device.</p>
      <div className="backup">
        <button type="button" className="btn btn--quiet" onClick={save} disabled={!answered}>
          Save to a file
        </button>
        <button type="button" className="btn btn--quiet" onClick={() => picker.current?.click()}>
          Restore from a file
        </button>
        <input ref={picker} type="file" accept="application/json,.json" hidden onChange={(event) => void restore(event.target.files?.[0])} />
      </div>
      {note && (
        <p className="help" role="status">
          {note}
        </p>
      )}
    </section>
  );

  const { streak, today: studiedToday } = streakOf(days);
  const fortnight = Array.from({ length: 14 }, (_, place) => {
    const date = dayKey(13 - place);
    return { date, answered: days[date]?.[0] ?? 0, correct: days[date]?.[1] ?? 0 };
  });
  const most = Math.max(1, ...fortnight.map((day) => day.answered));
  const today = fortnight[13].answered;

  return (
    <>
      <header className="head">
        <h1>Progress</h1>
      </header>
      {!answered ? (
        <>
          <Empty title="Nothing answered yet." action={<Link className="btn" to="/">Start practising</Link>}>
            Your figures appear here after your first practice set. They are kept in this browser only.
          </Empty>
          {backup}
        </>
      ) : (
        <>
          <dl className="stats stats--four">
            <div>
              <dt>Answers given</dt>
              <dd>
                <CountUp value={answered} />
              </dd>
            </div>
            <div>
              <dt>Right</dt>
              <dd>
                <CountText text={percent(correct, answered)} />
              </dd>
            </div>
            <div>
              <dt>Day streak</dt>
              <dd>
                <Flame lit={studiedToday} />
                <CountUp value={streak} />
              </dd>
            </div>
            <div>
              <dt>Timed tests</dt>
              <dd>
                <CountUp value={results.length} />
              </dd>
            </div>
          </dl>

          <section className="opens">
            <h2>The last fourteen days</h2>
            <p>
              {today ? `${plural(today, "answer")} today.` : "Nothing answered today yet."} {streak > 1 && !studiedToday ? "Answer one question to keep your streak." : ""}
            </p>
            <ol className="days" aria-label="Answers given each day">
              {fortnight.map((day, place) => {
                const name = weekday(day.date);
                return (
                  <li
                    key={day.date}
                    className={[place === 13 ? "is-today" : "", day.answered ? "" : "is-empty"].join(" ").trim() || undefined}
                    style={{ "--i": place, "--h": day.answered / most } as CSSProperties}
                  >
                    <span className="days__track" aria-hidden="true">
                      {day.answered > 0 && <span className="days__count">{day.answered}</span>}
                      <span className="days__bar" style={{ transform: `scaleY(${day.answered / most})` }} />
                    </span>
                    <span className="days__day">
                      <span aria-hidden="true">
                        {name.slice(0, 1)}
                        <span className="days__more">{name.slice(1, 2)}</span>
                      </span>
                      <span className="visually-hidden">
                        {name}: {plural(day.answered, "answer")}, {day.correct} right
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <Load from={bank} rows={3}>
            {(index) => {
              const rows = index.subjects
                .map((subject) => {
                  const mine = Object.entries(last).filter(([uid]) => subjectOf(uid) === subject.slug);
                  return { subject, seen: mine.length, right: mine.filter(([, went]) => went === 1).length, total: countOf(subject, "mcq", lang) + countOf(subject, "qa", lang) };
                })
                .filter((row) => row.seen > 0);
              return (
                <>
                  <section className="opens">
                    <h2>By subject</h2>
                    <p>How much of each subject you have seen, and how much of that you had right at the last try.</p>
                    <ul className="subjects">
                      {rows.map((row, place) => (
                        <li key={row.subject.slug} data-exam={row.subject.slug} style={{ "--i": Math.min(place, 8) } as CSSProperties}>
                          <Link className="subject" to={`/subject/${row.subject.slug}`}>
                            <Ring share={row.right / row.seen} size={56} stroke={6}>
                              <span className="subject__percent">{percent(row.right, row.seen)}</span>
                            </Ring>
                            <span className="subject__body">
                              <span className="subject__name">{row.subject.name}</span>
                              <span className="bar" aria-hidden="true">
                                <span className="bar__fill" style={{ transform: `scaleX(${row.total > 0 ? Math.min(1, row.seen / row.total) : 0})` }} />
                              </span>
                              <span className="subject__seen">
                                Seen {row.seen.toLocaleString("en")} of {row.total.toLocaleString("en")}, {percent(row.right, row.seen)} right
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section className="opens">
                    <h2>Timed tests</h2>
                    {results.length ? (
                      <ResultRows results={results} index={index} />
                    ) : (
                      <Empty title="No timed test sat yet.">Each test you finish is kept here with its score and every answer.</Empty>
                    )}
                  </section>
                </>
              );
            }}
          </Load>

          {backup}

          <section className="opens">
            <h2>Start again</h2>
            <p>Your progress is kept in this browser and nowhere else. Clearing it cannot be undone.</p>
            <div className="head__actions">
              <button type="button" className="btn btn--quiet" onClick={() => forget.current?.showModal()}>
                Clear my progress
              </button>
            </div>
          </section>
          <dialog className="dialog dialog--confirm" ref={forget} aria-labelledby="forget-title">
            <h2 id="forget-title">Clear all progress?</h2>
            <p>This removes every answer, saved question and test result kept in this browser. It cannot be undone.</p>
            <div className="dialog__actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  forgetEverything();
                  forget.current?.close();
                }}
              >
                Clear it
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => forget.current?.close()}>
                Keep it
              </button>
            </div>
          </dialog>
        </>
      )}
    </>
  );
}
