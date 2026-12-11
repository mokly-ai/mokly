import { Sparkline } from "../charts/time-charts";
import { TextBar } from "../placeholders";

/** A tile's change over a window: its words and which way it went. */
export interface TileChange {
  /** The change as a reader says it, such as "+37 in 7 days". */
  text: string;
  direction: "up" | "down" | "flat";
}

/** The glyph beside a change, which repeats its sign and never replaces it. */
function ChangeGlyph({ direction }: { direction: TileChange["direction"] }) {
  if (direction === "flat") return null;
  return (
    <svg
      className="fo-tile-glyph"
      viewBox="0 0 12 12"
      width="12"
      height="12"
      aria-hidden="true"
    >
      <path d={direction === "up" ? "M6 2.5 10 8H2Z" : "M6 9.5 2 4h8Z"} />
    </svg>
  );
}

/**
 * One headline figure, as the catalogue's `dashboard/metric-tile.tsx` draws
 * it: its label, its value large, the change over a window of the stored
 * history with a glyph that repeats its sign, an optional muted line, and the
 * trend of the stored days. A tile with no stored day draws its value and its
 * line alone. While the read runs, the label stays and the value and the
 * change are bars over an empty trend of the same height.
 */
export function MetricTile({
  label,
  value,
  change,
  detail,
  trend,
  waiting = false,
}: {
  label: string;
  value: string;
  change?: TileChange;
  detail?: string;
  trend?: readonly number[];
  waiting?: boolean;
}) {
  return (
    <div className="fo-tile">
      <span className="fo-tile-label">{label}</span>
      {waiting ? (
        <>
          <TextBar width="4em" className="fo-tile-value" />
          <TextBar width="7em" className="fo-tile-change" />
          <span className="fo-sparkline" aria-hidden="true" />
        </>
      ) : (
        <>
          <span className="fo-tile-value">{value}</span>
          {change ? (
            <span className="fo-tile-change">
              <ChangeGlyph direction={change.direction} />
              {change.text}
            </span>
          ) : null}
          {detail ? <span className="fo-tile-detail">{detail}</span> : null}
          {trend && trend.length > 1 ? <Sparkline values={trend} /> : null}
        </>
      )}
    </div>
  );
}
