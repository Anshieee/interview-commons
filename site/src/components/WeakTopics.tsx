/**
 * What to work on after a timed test: the topics of that paper that went worst,
 * weakest first, each with a ring for how much of it was right and a button
 * that opens a practice set on exactly that topic. A paper with nothing to
 * mend shows nothing.
 */

import { Link } from "react-router-dom";

import { GoIcon, Ring } from "./Motion";

export type WeakTopic = { subject: string; topic: string; name: string; right: number; total: number };

export function WeakTopics({ topics }: { topics: WeakTopic[] }) {
  if (!topics.length) return null;
  const one = topics.length === 1;
  return (
    <section className="opens">
      <h2>{one ? "Work on this next" : "Work on these next"}</h2>
      <p>
        {one
          ? "Your weakest topic on this paper. Ten questions on it now is a good next step."
          : "Your weakest topics on this paper. Ten questions on each is a good next step."}
      </p>
      <ul className="rows weak">
        {topics.map((item) => (
          <li key={item.topic}>
            <div className="row row--lead">
              <span className="row__lead">
                <Ring share={item.right / item.total} size={52} stroke={6} />
              </span>
              <span className="row__title row__title--small">{item.name}</span>
              <span className="row__text weak__meta">
                <strong>{item.right}</strong> of {item.total} right
              </span>
              <span className="row__side">
                <Link className="btn btn--small weak__go" to={`/practice/${item.subject}?topic=${item.topic}`}>
                  Practise this topic
                  <GoIcon />
                </Link>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
