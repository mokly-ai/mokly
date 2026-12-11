import type { ReactNode } from "react";

import { TextBar } from "../placeholders";

/**
 * A titled card: a surface with a hairline and the Canvas radius, its title
 * at the interface title size with an optional muted line beside it, and an
 * optional figure or link at the head's end. Its title is the page's next
 * heading level, so a card is a section of the page.
 */
export function DataCard({
  title,
  meta,
  aside,
  flush = false,
  children,
}: {
  title: string;
  meta?: ReactNode;
  /** A figure or a link at the head's end. */
  aside?: ReactNode;
  /** Whether the body runs to the card's edges, as a table does. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="fo-card">
      <header className="fo-card-head">
        <div className="fo-card-heading">
          <h2 className="fo-card-title">{title}</h2>
          {meta ? <span className="fo-card-meta">{meta}</span> : null}
        </div>
        {aside ? <div className="fo-card-aside">{aside}</div> : null}
      </header>
      <div className={flush ? "fo-card-body fo-card-flush" : "fo-card-body"}>
        {children}
      </div>
    </section>
  );
}

/**
 * The figure at a card's head: a value in the interface title size with a
 * muted caption beneath it, such as the newest day of a chart.
 */
export function CardFigure({
  value,
  caption,
}: {
  value: ReactNode;
  caption: string;
}) {
  return (
    <span className="fo-card-figure">
      <span className="fo-card-figure-value">{value}</span>
      <span className="fo-card-figure-caption">{caption}</span>
    </span>
  );
}

/** What a card says when it has nothing to draw, in its body's place. */
export function CardNote({ children }: { children: ReactNode }) {
  return <p className="fo-card-note">{children}</p>;
}

/**
 * A card's facts: a muted label at the left and the value at the right edge,
 * in tabular figures, with a hairline between rows. While the read runs, each
 * value is a bar.
 */
export function CardFacts({
  rows,
  waiting = false,
}: {
  rows: readonly (readonly [label: string, value: ReactNode])[];
  waiting?: boolean;
}) {
  return (
    <dl className="fo-card-facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{waiting ? <TextBar width="3.5em" /> : value}</dd>
        </div>
      ))}
    </dl>
  );
}
