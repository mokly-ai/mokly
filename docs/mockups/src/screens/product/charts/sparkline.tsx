import { percentOf } from "./format";
import { linePath } from "./paths";

/**
 * A metric tile's trend: a series as one quiet line in the de-emphasis ink,
 * scaled between its own lowest and highest day, with the newest day as a
 * dot in the accent. It has no axis or label, so the tile's figure and its
 * change carry the numbers, and it is hidden from assistive technology.
 */
export function Sparkline({ values }: { values: readonly number[] }) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  // A flat series sits mid-height rather than on the floor.
  const ys = values.map((value) =>
    high === low ? 50 : 92 - percentOf(value, low, high) * 0.84,
  );
  const last = ys[ys.length - 1] ?? 50;
  return (
    <span className="fo-sparkline" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path
          className="fo-sparkline-stroke"
          d={linePath(ys)}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="fo-sparkline-dot" style={{ top: last + "%" }} />
    </span>
  );
}
