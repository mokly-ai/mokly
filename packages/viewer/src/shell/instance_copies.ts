/**
 * The copies of an instance: a slot can render one instance in several
 * places with one key, and each place is a copy with its own range. The
 * canvas selection keeps a chosen copy beside the instance key, as the range
 * id `r-n` of that copy.
 */

import type { CatalogueUsage, ComponentRangeRecord } from "@mokly/model";

/** The copies of each instance of a ready usage, as range ids in range order. */
export function instanceCopies(
  usage: Extract<CatalogueUsage, { status: "ready" }>,
): ReadonlyMap<string, readonly string[]> {
  const copies = new Map<string, string[]>(
    usage.instances.map((instance) => [instance.key, []]),
  );
  for (const range of usage.ranges)
    if (range.target.kind === "instance")
      copies.get(range.target.instanceKey)?.push(range.id);
  return copies;
}

/** The copies of one instance, as range ids in range order. */
export function copiesOf(
  ranges: readonly ComponentRangeRecord[],
  key: string,
): string[] {
  return ranges.flatMap((range) =>
    range.target.kind === "instance" && range.target.instanceKey === key
      ? [range.id]
      : [],
  );
}

/** The first copy of an instance: its range with the lowest index. */
export function firstCopy(
  ranges: readonly ComponentRangeRecord[],
  key: string,
): string | undefined {
  return ranges.find(
    (range) =>
      range.target.kind === "instance" && range.target.instanceKey === key,
  )?.id;
}

/**
 * The chosen copy of a new instance selection: `copy` while the frame's
 * ready ranges give it to the key, else the first copy.
 */
export function chosenCopy(
  ranges: readonly ComponentRangeRecord[],
  key: string,
  copy?: string,
): string | undefined {
  return keptCopy(copiesOf(ranges, key), copy);
}

/**
 * The copy that a selection keeps of its instance's copies: its chosen copy
 * while that is still a copy of the instance, else the first copy.
 */
export function keptCopy(
  copies: readonly string[],
  copy: string | undefined,
): string | undefined {
  return copy !== undefined && copies.includes(copy) ? copy : copies[0];
}
