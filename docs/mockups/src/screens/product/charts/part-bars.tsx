import { TextBar } from "../placeholders";

import { formatCount, formatShare } from "./format";

/** One part of a whole: its key, its label and its count. */
export interface Part {
  key: string;
  label: string;
  count: number;
}

/**
 * One whole split into its parts, as ranked bars: one row per part, largest
 * first, each with its name, a thin bar whose length is the part's share of
 * the whole, its count and its share. The emphasised part takes the accent
 * and every other part the neutral ink, so the bars compare on one baseline
 * and the words, never the colour, say which part is which. The rows are one
 * list for assistive technology, and each row's words are its name. While the
 * read runs, the names stay and each bar and figure is a placeholder.
 */
export function PartBars({
  label,
  parts,
  emphasis,
  waiting = false,
}: {
  /** What the whole is, which names the list. */
  label: string;
  parts: readonly Part[];
  /** The key of the part the card's figure is about. */
  emphasis: string;
  waiting?: boolean;
}) {
  const whole = parts.reduce((sum, part) => sum + part.count, 0);
  const ranked = waiting
    ? parts
    : [...parts].sort((left, right) => right.count - left.count);
  return (
    <ul className="fo-parts" aria-label={label}>
      {ranked.map((part) => (
        <li key={part.key} className="fo-part">
          <span className="fo-part-label">{part.label}</span>
          <span className="fo-part-track" aria-hidden="true">
            {waiting ? null : (
              <span
                className={
                  "fo-part-fill" +
                  (part.key === emphasis ? " fo-part-emphasis" : "")
                }
                style={{
                  width: (whole === 0 ? 0 : (part.count * 100) / whole) + "%",
                }}
              />
            )}
          </span>
          {waiting ? (
            <TextBar width="3.5em" className="fo-part-count" />
          ) : (
            <>
              <span className="fo-part-count">{formatCount(part.count)}</span>
              <span className="fo-part-share">
                {formatShare(part.count, whole)}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
