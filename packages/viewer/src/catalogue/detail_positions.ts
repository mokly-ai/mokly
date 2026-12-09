/** Look up positions in the three record tables of a detail file. */

import type {
  ComponentRangeRecord,
  ComponentSlotRecord,
  DetailInstanceRecord,
  DetailSlotRecord,
  InstancePosition,
  RangePosition,
  SlotPosition,
} from "@mokly/model";

/** A table position that the file cannot decode, or a cycle of positions. */
export class DetailPositionError extends Error {}

/** Read an instance node or a decoded table instance. */
export function instanceAt<T extends { readonly record: DetailInstanceRecord }>(
  instances: readonly T[],
  position: InstancePosition,
): T {
  return recordAt(instances, position);
}

/** Read a slot node or a decoded table slot. */
export function slotAt<
  T extends { readonly record: DetailSlotRecord } | ComponentSlotRecord,
>(slots: readonly T[], position: SlotPosition): T {
  return recordAt(slots, position);
}

/** Read a decoded table range. */
export function rangeAt(
  ranges: readonly ComponentRangeRecord[],
  position: RangePosition,
): ComponentRangeRecord {
  return recordAt(ranges, position);
}

function recordAt<T>(table: readonly T[], position: unknown): T {
  const index = typeof position === "string" ? Number(position) : position;
  if (
    typeof index === "number" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < table.length &&
    (typeof position !== "string" || String(index) === position)
  ) {
    const value = table[index];
    if (value !== undefined) return value;
  }
  const reference =
    typeof position === "number" || typeof position === "string"
      ? position
      : typeof position;
  throw new DetailPositionError(
    `Missing detail record at position ${reference}`,
  );
}
