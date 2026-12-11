/**
 * The number formats and the scale that the dashboard figures share, as the
 * catalogue's `charts/format.ts` writes them. They read no locale: a count
 * groups its thousands with commas, and a storage size is in gigabytes with
 * one decimal.
 */

/** A count with its thousands grouped, such as "18,204". */
export function formatCount(value: number): string {
  const digits = String(Math.round(Math.abs(value)));
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (value < 0 ? "-" : "") + grouped;
}

/** Stored bytes in decimal gigabytes with one decimal, such as "412.6 GB". */
export function formatStorage(bytes: number): string {
  const tenths = Math.round(Math.abs(bytes) / 1e8);
  const sign = bytes < 0 && tenths > 0 ? "-" : "";
  return tenths === 0
    ? "0 GB"
    : sign + formatCount(Math.floor(tenths / 10)) + "." + (tenths % 10) + " GB";
}

/** A part of a whole as a percentage: one decimal below 10%, else whole. */
export function formatShare(part: number, whole: number): string {
  if (whole === 0) return "0%";
  const tenths = Math.round((part * 1000) / whole);
  return tenths < 100
    ? Math.floor(tenths / 10) + "." + (tenths % 10) + "%"
    : Math.round(tenths / 10) + "%";
}

/** A part of a whole as a percentage with one decimal, such as "92.7%". */
export function formatRate(part: number, whole: number): string {
  const tenths = whole === 0 ? 0 : Math.round((part * 1000) / whole);
  return Math.floor(tenths / 10) + "." + (tenths % 10) + "%";
}

/** A signed change, such as "+37" or "−4". */
export function formatChange(
  change: number,
  format: (value: number) => string = formatCount,
): string {
  return (change < 0 ? "−" : "+") + format(Math.abs(change));
}

/** One round step: 1, 2 or 5 times a power of ten, at least `raw`. */
function roundStep(raw: number): number {
  let power = 1;
  while (power * 10 <= raw) power *= 10;
  while (power > raw && power > 1) power /= 10;
  for (const factor of [1, 2, 5, 10])
    if (power * factor >= raw) return power * factor;
  return power * 10;
}

/** A value axis: its bottom, its top and the step between its gridlines. */
export interface ChartAxis {
  floor: number;
  ceiling: number;
  step: number;
}

/**
 * A value axis with about four round gridlines that holds `min` to `max`. A
 * count per day starts at zero; a running total starts at a round value below
 * its lowest day, so its line uses the plot's height.
 */
export function niceRange(
  min: number,
  max: number,
  fromZero: boolean,
): ChartAxis {
  const low = fromZero ? 0 : min;
  const step = roundStep(Math.max(1, (max - low) / 4));
  const floor = fromZero ? 0 : Math.floor(low / step) * step;
  const ceiling = Math.max(floor + step, Math.ceil(max / step) * step);
  return { floor, ceiling, step };
}

/** Where a value sits between the bottom and the top of an axis, 0 to 100. */
export function percentOf(value: number, floor: number, ceiling: number) {
  return ceiling === floor ? 0 : ((value - floor) * 100) / (ceiling - floor);
}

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
