/**
 * The SVG path through a series's points across a 100-unit-wide plot: `ys`
 * are the points' heights from the top, 0 to 100, spread evenly from the
 * left edge to the right one.
 */
export function linePath(ys: readonly number[]): string {
  const step = ys.length > 1 ? 100 / (ys.length - 1) : 0;
  return ys
    .map(
      (y, index) =>
        (index === 0 ? "M" : "L") + round(index * step) + " " + round(y),
    )
    .join(" ");
}

/** A coordinate with two decimals, so the markup stays short and stable. */
function round(value: number): string {
  return String(Math.round(value * 100) / 100);
}
