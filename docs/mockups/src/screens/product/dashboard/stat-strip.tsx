import type { ReactNode } from "react";

import { TextBar } from "../placeholders";

/** One fact of a strip: its label and its value. */
export type Stat = readonly [label: string, value: ReactNode];

/**
 * Key facts side by side as small stat blocks: a muted label over a value in
 * the interface title size, separated by hairlines, wrapping to two columns
 * on a phone. While the read runs, each label stays and each value is a bar.
 */
export function StatStrip({
  label,
  stats,
  waiting = false,
}: {
  /** What the facts are about, which names the list. */
  label: string;
  stats: readonly Stat[];
  waiting?: boolean;
}) {
  return (
    <dl className="fo-stats" aria-label={label}>
      {stats.map(([name, value]) => (
        <div key={name} className="fo-stat">
          <dt>{name}</dt>
          <dd>{waiting ? <TextBar width="4em" /> : value}</dd>
        </div>
      ))}
    </dl>
  );
}
