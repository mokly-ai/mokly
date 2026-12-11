/**
 * The number formats and the scale the operator figures share. They read no
 * locale: a count groups its thousands with commas, as every product figure
 * does, and a storage size is in gigabytes with one decimal.
 */

/** A count with its thousands grouped, such as "18,204". */
export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Stored bytes given in tenths of a gigabyte, such as "412.6 GB". */
export function formatStorage(tenths: number): string {
  return tenths === 0
    ? "0 GB"
    : formatCount(Math.floor(tenths / 10)) + "." + (tenths % 10) + " GB";
}

/** A part of a whole as a percentage: one decimal below 10%, else whole. */
export function formatShare(part: number, whole: number): string {
  if (whole === 0) return "0%";
  const tenths = Math.round((part * 1000) / whole);
  return tenths < 100
    ? Math.floor(tenths / 10) + "." + (tenths % 10) + "%"
    : Math.round(tenths / 10) + "%";
}

/** A signed change, such as "+37" or "−4". */
export function formatChange(change: number, format = formatCount): string {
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

/**
 * A value axis with about four round gridlines that holds `min` to `max`. A
 * count per day starts at zero; a running total starts at a round value below
 * its lowest day, so its line uses the plot's height.
 */
export function niceRange(
  min: number,
  max: number,
  fromZero: boolean,
): { floor: number; ceiling: number; step: number } {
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
