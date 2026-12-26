/**
 * A timed test, in three screens: the paper before it starts, the sitting, and
 * the result. The paper is drawn afresh each time from the question bank. It is
 * kept in this browser while it runs, so a closed tab does not lose it, and the
 * clock keeps running meanwhile.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { CheckIcon, ClockIcon, CrossIcon, FlagIcon, SaveIcon, SheetIcon } from "../components/Icons";
import { CountUp, GoIcon, SubjectGlyph, confetti } from "../components/Motion";
import { Explanation, QuestionBlock, SaveButton } from "../components/QuestionBlock";
import { ResultHero } from "../components/ResultHero";
import { Bar, Empty, ErrorNote, Load, Skeleton } from "../components/States";
import { WeakTopics } from "../components/WeakTopics";
import type { WeakTopic } from "../components/WeakTopics";
import { isGiven, isRight, loadByUids, seedOf } from "../lib/bank";
import type { Given, Index, Question, TestSpec } from "../lib/bank";
import { clock, dayMonth, plural } from "../lib/format";
import { useBank, useLang, useLoad, useTitle } from "../lib/hooks";
import { displayOrder } from "../lib/shuffle";
import { finishAttempt, getStore, setAttempt, useStore } from "../lib/store";
import type { Attempt, TestResult } from "../lib/store";
import { startPaper } from "../lib/tests";

const sizeOf = (test: TestSpec) => test.sections.reduce((sum, section) => sum + section.count, 0);

// ---------------------------------------------------------------- before it starts

export function TestIntro() {
  const { slug } = useParams();
  const bank = useBank();
  return (
    <Load from={bank} shape="tiles" rows={3}>
      {(index) => {
        const test = index.tests.find((item) => item.slug === slug);
        return test ? <Intro index={index} test={test} /> : <Empty title="There is no such test." action={<Link className="btn" to="/">Go home</Link>} />;
      }}
    </Load>
  );
}

function Intro({ index, test }: { index: Index; test: TestSpec }) {
  const lang = useLang();
  const navigate = useNavigate();
  const { attempt, results } = useStore();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const subject = index.subjects.find((item) => item.slug === test.subject);
  const running = attempt?.test === test.slug && attempt.endsAt > Date.now() ? attempt : null;
  const other = attempt && !running && attempt.endsAt > Date.now() ? attempt.name ?? "Another test" : undefined;
  const past = results.filter((result) => result.test === test.slug);
  useTitle(test.name);

  const start = async () => {
    setStarting(true);
    setError(undefined);
    try {
      await startPaper(index, lang, {
        slug: test.slug,
        name: test.name,
        subject: test.subject,
        minutes: test.minutes,
        parts: test.sections.map((section) => ({ label: section.label, subject: section.subject ?? test.subject, group: section.group, count: section.count })),
      });
      navigate("/attempt");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong.");
      setStarting(false);
    }
  };

  return (
    <div data-exam={test.subject}>
      <header className="banner">
        <div className="head">
          <h1>{test.name}</h1>
          <p className="lead">{test.description}</p>
        </div>
        <SubjectGlyph subject={test.subject} big />
      </header>
      <dl className="stats">
        <div>
          <dt>Questions</dt>
          <dd>
            <CountUp value={sizeOf(test)} />
          </dd>
        </div>
        <div>
          <dt>Marks</dt>
          <dd>
            <CountUp value={sizeOf(test)} />
          </dd>
        </div>
        <div>
          <dt>Minutes</dt>
          <dd>
            <CountUp value={test.minutes} />
          </dd>
        </div>
      </dl>
      <div className="paper__brief opens">
        <h2 className="visually-hidden">The rules</h2>
        <ul className="rules">
          <li>
            <span className="rules__icon" aria-hidden="true">
              <CheckIcon />
            </span>
            One mark for a right answer. Nothing is taken off for a wrong one or a blank.
          </li>
          <li>
            <span className="rules__icon" aria-hidden="true">
              <SheetIcon />
            </span>
            The paper is drawn afresh from the bank each time, so no two sittings are the same.
          </li>
          <li>
            <span className="rules__icon" aria-hidden="true">
              <SaveIcon />
            </span>
            Your answers are kept in this browser as you go.
          </li>
          <li>
            <span className="rules__icon" aria-hidden="true">
              <ClockIcon />
            </span>
            When the time is up the paper is marked as it stands.
          </li>
        </ul>
        {other && (
          <p className="pass pass--quiet" role="note">
            {other} is still running. Starting this test ends that one without a result.
          </p>
        )}
        <div className="paper__actions">
          {running ? (
            <Link className="btn paper__start" to="/attempt">
              Carry on, {clock((running.endsAt - Date.now()) / 1000)} left
              <GoIcon />
            </Link>
          ) : (
            <button type="button" className="btn paper__start" onClick={() => void start()} disabled={starting} aria-busy={starting}>
              Start the test
              <GoIcon />
            </button>
          )}
          <Link className="linkbtn" to={subject ? `/subject/${test.subject}` : "/"}>
            Back to {subject?.name ?? "home"}
          </Link>
        </div>
        {error && <p className="help help--error" role="alert">{error}</p>}
      </div>

      <section className="opens">
        <h2>What is on the paper</h2>
        <ol className="paper__parts">
          {test.sections.map((section, place) => (
            <li key={section.label} style={{ "--i": Math.min(place, 8) } as CSSProperties}>
              <span className="paper__number" aria-hidden="true">
                {place + 1}
              </span>
              <span className="paper__name">{section.label}</span>
              <span className="paper__meta">
                <span>{plural(section.count, "question")}</span>
                <span>{plural(section.count, "mark")}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {past.length > 0 && (
        <section className="opens">
          <h2>Your sittings</h2>
          <ResultRows results={past} index={index} />
        </section>
      )}
    </div>
  );
}

/** Finished tests as rows, each leading to its result. Used here and on the Progress screen. */
export function ResultRows({ results, index }: { results: TestResult[]; index: Index }) {
  return (
    <ul className="rows">
      {results.map((result) => {
        const test = index.tests.find((item) => item.slug === result.test);
        const total = result.sections.reduce((sum, section) => sum + section.uids.length, 0);
        return (
          <li key={result.id} data-exam={result.subject ?? test?.subject}>
            <Link className="row row--lead" to={`/result/${result.id}`}>
              <span className="row__lead row__icon" aria-hidden="true">
                <CheckIcon />
              </span>
              <span className="row__title row__title--small">{result.name ?? test?.name ?? "Timed test"}</span>
              <span className="row__text">
                {dayMonth(result.at)} · {plural(Object.keys(result.answers).length, "answer")} of {total} in {clock(result.seconds)}
              </span>
              <span className="row__side">
                <span className="examcard__go" aria-hidden="true">
                  <GoIcon />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- the sitting

export function AttemptPage() {
  const bank = useBank();
  const navigate = useNavigate();
  const [attempt] = useState(() => getStore().attempt); // the paper as it was when the screen opened
  const index = bank.data;
  const loaded = useLoad(
    async () => (index && attempt ? loadByUids(index, attempt.lang, attempt.sections.flatMap((section) => section.uids)) : undefined),
    [index, attempt],
  );
  const done = useCallback((id: string) => navigate(`/result/${id}`, { replace: true }), [navigate]);

  if (!attempt) return <Navigate to="/" replace />;
  if (index && loaded.data?.length) return <Sitting attempt={attempt} questions={loaded.data} onDone={done} />;
  return (
    <main className="container container--read sitting__body">
      {bank.error || loaded.error ? (
        <ErrorNote message={bank.error ?? loaded.error ?? ""} onRetry={bank.error ? bank.reload : loaded.reload} />
      ) : index && loaded.data ? (
        <Empty title="This test's questions are no longer in the bank." action={<Link className="btn" to="/" onClick={() => setAttempt(null)}>Go home</Link>} />
      ) : (
        <Skeleton shape="question" />
      )}
    </main>
  );
}

type SittingProps = { attempt: Attempt; questions: Question[]; onDone: (id: string) => void };

function Sitting({ attempt, questions, onDone }: SittingProps) {
  const test = { name: attempt.name ?? "Timed test", subject: attempt.subject ?? "", back: attempt.test === "custom" ? "/build" : `/test/${attempt.test}` };
  const [answers, setAnswers] = useState<Record<string, Given>>(attempt.answers);
  const [marked, setMarked] = useState<string[]>(attempt.marked);
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((attempt.endsAt - Date.now()) / 1000)));
  useTitle(test.name);

  const sheet = useRef({ answers, marked });
  sheet.current = { answers, marked };
  const handed = useRef(false);
  const sheetDialog = useRef<HTMLDialogElement>(null);
  const handInDialog = useRef<HTMLDialogElement>(null);

  const orders = useMemo(() => new Map(questions.map((q) => [q.uid, displayOrder(q.kind, q.options.length, seedOf(attempt.id + q.uid))])), [attempt.id, questions]);
  const sectionOf = useMemo(() => new Map(attempt.sections.flatMap((section) => section.uids.map((uid) => [uid, section.label] as const))), [attempt.sections]);

  const handIn = useCallback(() => {
    if (handed.current) return;
    handed.current = true;
    handInDialog.current?.close();
    const byUid = new Map(questions.map((q) => [q.uid, q]));
    const result = finishAttempt({ ...attempt, ...sheet.current }, (uid, given) => {
      const asked = byUid.get(uid);
      return !!asked && isRight(asked, given);
    });
    onDone(result.id);
  }, [attempt, onDone, questions]);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((attempt.endsAt - Date.now()) / 1000)));
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [attempt.endsAt]);

  useEffect(() => {
    if (left === 0) handIn();
  }, [left, handIn]);

  // Each change is kept at once, so a closed tab loses nothing.
  useEffect(() => {
    if (!handed.current) setAttempt({ ...attempt, answers, marked });
  }, [answers, marked, attempt]);

  const question = questions[index];
  const chosen = answers[question.uid];
  const isMarked = marked.includes(question.uid);
  const answered = questions.filter((q) => isGiven(q, answers[q.uid])).length;

  const choose = (given: Given | null) =>
    setAnswers((before) => {
      const after = { ...before };
      if (given === null || !isGiven(question, given)) delete after[question.uid];
      else after[question.uid] = given;
      return after;
    });
  const clear = () =>
    setAnswers((before) => {
      const after = { ...before };
      delete after[question.uid];
      return after;
    });
  const toggleMark = () => setMarked((before) => (before.includes(question.uid) ? before.filter((uid) => uid !== question.uid) : [...before, question.uid]));
  const go = (to: number) => {
    setIndex(Math.min(questions.length - 1, Math.max(0, to)));
    sheetDialog.current?.close();
    window.scrollTo(0, 0);
  };

  const parts = useMemo(() => {
    const grouped = new Map<string, number[]>();
    questions.forEach((q, place) => grouped.set(sectionOf.get(q.uid) ?? "", [...(grouped.get(sectionOf.get(q.uid) ?? "") ?? []), place]));
    return [...grouped.entries()];
  }, [questions, sectionOf]);

  return (
    <div className="sitting" data-exam={test.subject}>
      <header className="focusbar">
        <div className="container container--read focusbar__row">
          <Link className="iconbtn" to={test.back} aria-label="Leave the test. The clock keeps running.">
            <CrossIcon />
          </Link>
          <h1 className="focusbar__title">{test.name}</h1>
          <div className="focusbar__side">
            <span className={left <= 60 ? "timer timer--late" : "timer"} role="timer" aria-label={`${clock(left)} left`}>
              <ClockIcon />
              {clock(left)}
            </span>
            <button type="button" className="iconbtn" aria-label="Open the answer sheet" onClick={() => sheetDialog.current?.showModal()}>
              <SheetIcon />
            </button>
          </div>
        </div>
        <Bar part={answered} whole={questions.length} />
      </header>
      <p className="visually-hidden" role="status">
        {left <= 60 && left > 0 ? "One minute left." : ""}
      </p>

      <main className="container container--read sitting__body">
        <QuestionBlock
          key={question.uid}
          question={question}
          order={orders.get(question.uid) ?? []}
          given={chosen}
          onGive={choose}
          live
          number={index + 1}
          label={`${sectionOf.get(question.uid) ?? ""}, 1 mark`}
          tools={
            <button type="button" className="iconbtn" aria-pressed={isMarked} aria-label={isMarked ? "Remove the review mark" : "Mark to review later"} onClick={toggleMark}>
              <FlagIcon filled={isMarked} />
            </button>
          }
        >
          <div className="question__tools">
            <button type="button" className="linkbtn" onClick={clear} disabled={!isGiven(question, chosen)}>
              Clear my answer
            </button>
          </div>
        </QuestionBlock>
      </main>

      <footer className="actionbar">
        <div className="container container--read actionbar__row">
          <button type="button" className="btn btn--quiet" onClick={() => go(index - 1)} disabled={index === 0}>
            Previous
          </button>
          <small>
            {index + 1} of {questions.length}
          </small>
          {index < questions.length - 1 ? (
            <button type="button" className="btn" onClick={() => go(index + 1)}>
              Next
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => handInDialog.current?.showModal()}>
              Hand in
            </button>
          )}
        </div>
      </footer>

      <dialog className="dialog dialog--sheet" ref={sheetDialog} aria-labelledby="sheet-title">
        <span className="dialog__grip" aria-hidden="true" />
        <div className="dialog__head">
          <h2 id="sheet-title">Answer sheet</h2>
          <button type="button" className="iconbtn" aria-label="Close the answer sheet" onClick={() => sheetDialog.current?.close()}>
            <CrossIcon />
          </button>
        </div>
        <p className="ui muted sheet__summary">
          {answered} of {questions.length} answered, {clock(left)} left
        </p>
        <Bar part={answered} whole={questions.length} />
        {parts.map(([label, places]) => (
          <section className="sheet__part" key={label}>
            <h3>{label}</h3>
            <ol className="sheet__grid">
              {places.map((place) => {
                const q = questions[place];
                const filled = isGiven(q, answers[q.uid]);
                const flagged = marked.includes(q.uid);
                return (
                  <li key={q.uid} style={{ "--i": Math.min(place, 24) } as CSSProperties}>
                    <button
                      type="button"
                      className={`sheet__cell${filled ? " is-answered" : ""}${flagged ? " is-marked" : ""}`}
                      aria-current={place === index ? "true" : undefined}
                      aria-label={`Question ${place + 1}, ${filled ? "answered" : "blank"}${flagged ? ", marked to review" : ""}`}
                      onClick={() => go(place)}
                    >
                      {place + 1}
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        <ul className="sheet__key" aria-label="What the squares mean">
          <li>
            <span className="sheet__cell is-answered" /> Answered
          </li>
          <li>
            <span className="sheet__cell" /> Blank
          </li>
          <li>
            <span className="sheet__cell is-marked" /> Marked to review
          </li>
        </ul>
        <div className="dialog__actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              sheetDialog.current?.close();
              handInDialog.current?.showModal();
            }}
          >
            Hand in the paper
          </button>
        </div>
      </dialog>

      <dialog className="dialog dialog--confirm" ref={handInDialog} aria-labelledby="handin-title">
        <span className="dialog__grip" aria-hidden="true" />
        <span className="dialog__badge" aria-hidden="true">
          <SheetIcon />
        </span>
        <h2 id="handin-title">Hand in the paper?</h2>
        <p>
          You have answered {answered} of {questions.length} with {clock(left)} left. Answers cannot be changed after this.
        </p>
        <div className="dialog__actions">
          <button type="button" className="btn" onClick={handIn}>
            Hand it in
          </button>
          <button type="button" className="btn btn--quiet" onClick={() => handInDialog.current?.close()}>
            Keep working
          </button>
        </div>
      </dialog>
    </div>
  );
}

// ---------------------------------------------------------------- the result

const SHOWS = [
  { key: "all", label: "All" },
  { key: "wrong", label: "Wrong" },
  { key: "blank", label: "Left blank" },
];

export function ResultPage() {
  const { id = "" } = useParams();
  const bank = useBank();
  const result = useStore().results.find((item) => item.id === id);
  const index = bank.data;
  const loaded = useLoad(
    async () => (index && result ? loadByUids(index, result.lang, result.sections.flatMap((section) => section.uids)) : undefined),
    [index, result?.id],
  );
  if (!result) return <Empty title="That result is not in this browser." action={<Link className="btn" to="/progress">See my progress</Link>}>Results are kept only in the browser the test was sat in.</Empty>;
  if (bank.error || loaded.error) return <ErrorNote message={bank.error ?? loaded.error ?? ""} onRetry={bank.error ? bank.reload : loaded.reload} />;
  if (!index || !loaded.data) return <Skeleton shape="result" rows={3} />;
  return <Result index={index} result={result} questions={loaded.data} />;
}

function Result({ index, result, questions }: { index: Index; result: TestResult; questions: Question[] }) {
  const [search] = useSearchParams();
  const show = search.get("show") ?? "all";
  const test = index.tests.find((item) => item.slug === result.test);
  const name = result.name ?? test?.name ?? "Timed test";
  const subject = result.subject ?? test?.subject;
  useTitle(`${name} result`);

  const byUid = new Map(questions.map((question) => [question.uid, question]));
  const went = (uid: string) => {
    const question = byUid.get(uid);
    const given = result.answers[uid];
    return !question || !isGiven(question, given) ? "blank" : isRight(question, given) ? "right" : "wrong";
  };
  const tally = (uids: string[]) => ({
    right: uids.filter((uid) => went(uid) === "right").length,
    wrong: uids.filter((uid) => went(uid) === "wrong").length,
    blank: uids.filter((uid) => went(uid) === "blank").length,
  });
  const all = result.sections.flatMap((section) => section.uids);
  const total = tally(all);
  const share = all.length ? total.right / all.length : 0;
  const praise = share >= 0.85 ? "Excellent" : share >= 0.7 ? "Very good" : share >= 0.5 ? "Good work" : share >= 0.3 ? "Getting there" : "Keep practising";

  // A paper passed well is worth a shower of confetti, once, when the result is fresh.
  const fresh = Date.now() - result.at < 15_000;
  useEffect(() => {
    if (share < 0.5 || !fresh) return;
    const timer = window.setTimeout(() => confetti({ rain: true, count: 120 }), 500);
    return () => window.clearTimeout(timer);
  }, [share, fresh]);

  // The topics that went worst: at least one wrong or blank, under two in three right, weakest first.
  const topics = new Map<string, WeakTopic>();
  for (const question of questions) {
    const row = topics.get(question.topic) ?? { subject: question.subject, topic: question.topic, name: question.topicName, right: 0, total: 0 };
    row.total += 1;
    row.right += went(question.uid) === "right" ? 1 : 0;
    topics.set(question.topic, row);
  }
  const weak = [...topics.values()]
    .filter((row) => row.right / row.total < 2 / 3)
    .sort((a, b) => a.right / a.total - b.right / b.total || b.total - a.total)
    .slice(0, 3);

  const numbered = questions.map((question, place) => ({ question, number: place + 1 }));
  const listed = numbered.filter(({ question }) => (show === "wrong" ? went(question.uid) === "wrong" : show === "blank" ? went(question.uid) === "blank" : true));
  const sectionOf = new Map(result.sections.flatMap((section) => section.uids.map((uid) => [uid, section.label] as const)));

  return (
    <div data-exam={subject}>
      <header className="head">
        <h1>{name}</h1>
      </header>
      <ResultHero
        share={share}
        figure={<CountUp value={total.right} />}
        of={`out of ${all.length}`}
        praise={praise}
        detail={`Sat on ${dayMonth(result.at)}.`}
        tally={[
          { label: "Right", value: <CountUp value={total.right} />, tone: "right" },
          { label: "Wrong", value: <CountUp value={total.wrong} />, tone: "wrong" },
          { label: "Left blank", value: <CountUp value={total.blank} />, tone: "plain" },
          { label: "Time used", value: clock(result.seconds), tone: "plain" },
        ]}
        win={share >= 0.5}
      />
      <div className="stack opens">
        <div className="head__actions">
          <Link className="btn" to={test ? `/test/${test.slug}` : "/build"}>
            {test ? "Sit another paper" : "Build another test"}
          </Link>
          <Link className="linkbtn" to="/progress">
            See my progress
          </Link>
        </div>
      </div>

      <WeakTopics topics={weak} />

      {result.sections.length > 1 && (
        <section className="opens">
          <h2>By section</h2>
          <ul className="split">
            {result.sections.map((section, place) => {
              const part = tally(section.uids);
              return (
                <li key={section.label} className="split__row" style={{ "--i": Math.min(place, 8) } as CSSProperties}>
                  <div className="split__top">
                    <span className="split__name">{section.label}</span>
                    <span className="split__score">
                      {part.right} <small>of {section.uids.length}</small>
                    </span>
                  </div>
                  <span className="bar" aria-hidden="true">
                    <span className="bar__fill" style={{ transform: `scaleX(${section.uids.length ? part.right / section.uids.length : 0})` }} />
                  </span>
                  <ul className="split__counts">
                    <li className="is-right">{part.right} right</li>
                    <li className="is-wrong">{part.wrong} wrong</li>
                    <li className="is-blank">{part.blank} blank</li>
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="opens">
        <h2>Every question</h2>
        <nav className="tabs" aria-label="Which questions to show">
          {SHOWS.map((item) => (
            <Link key={item.key} to={item.key === "all" ? "?" : `?show=${item.key}`} replace aria-current={show === item.key ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        {listed.length ? (
          <ol className="review">
            {listed.map(({ question, number }) => (
              <li key={question.uid}>
                <QuestionBlock
                  question={question}
                  order={question.options.map((_, at) => at)}
                  given={result.answers[question.uid] ?? null}
                  reveal
                  number={number}
                  label={`${sectionOf.get(question.uid) ?? ""} · ${question.topicName}${went(question.uid) === "blank" ? ", left blank" : ""}`}
                  tools={<SaveButton uid={question.uid} />}
                  lang={result.lang}
                >
                  <Explanation text={question.explanation} />
                </QuestionBlock>
              </li>
            ))}
          </ol>
        ) : (
          <Empty title={show === "wrong" ? "No wrong answers." : "Nothing left blank."} />
        )}
      </section>
    </div>
  );
}
