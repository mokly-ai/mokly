import { MockLink } from "@mokly/mokly";

import type { LoadedPanelRow } from "./panel-rows";

/**
 * A row's one status at its end, such as History's Build failed: its words,
 * and the drawing it opens where it is a link of its own.
 */
export interface RowFlag {
  label: string;
  to?: string;
}

/**
 * The row's end: its flag, the mark of the row the reader is on, or an empty
 * column that keeps the SHAs in line. A flag that leads somewhere is a link
 * beside the row's own link, never inside it, so a press on it opens its own
 * drawing and a press on the rest of the row opens the row's.
 */
export function RowEnd({ row }: { row: LoadedPanelRow }) {
  if (row.flag !== undefined)
    return (
      <span className="fo-canvas-row-end">
        {row.flag.to === undefined ? (
          <span className="fo-canvas-row-flag">{row.flag.label}</span>
        ) : (
          <MockLink className="fo-canvas-row-flag" to={row.flag.to}>
            {row.flag.label}
          </MockLink>
        )}
      </span>
    );
  return row.mark === undefined ? (
    <span className="fo-canvas-row-end" />
  ) : (
    <span className="fo-canvas-row-end fo-canvas-row-mark">{row.mark}</span>
  );
}
