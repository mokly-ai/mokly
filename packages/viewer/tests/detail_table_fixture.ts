/** Write the record table of a test file by position, as the core's encoder does. */

import type {
  CatalogueUsage,
  ComponentInputOwner,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentRangeTarget,
  ComponentSlotRecord,
  DetailFileUsage,
  DetailInputOwner,
  DetailRangeTarget,
  DetailRecords,
} from "@mokly/model";

/**
 * The record table of one file while its views are written. It interns each
 * record by its fields without `order` and `source`, with the key that each
 * reference names. Then it writes each reference as the position of the first
 * table record with that key.
 */
export class RecordTableWriter {
  private readonly instances = new Interned<ComponentInstanceRecord>();
  private readonly slots = new Interned<ComponentSlotRecord>();
  private readonly ranges = new Interned<ComponentRangeRecord>();
  private readonly firstInstance = new Map<string, number>();
  private readonly firstSlot = new Map<string, number>();

  /** A view's positions: instances by saved order then key, slots and ranges as listed. */
  usage(usage: CatalogueUsage): DetailFileUsage {
    if (usage.status !== "ready") return usage;
    const instances = [...usage.instances].sort(
      (left, right) =>
        left.order - right.order || compareKeys(left.key, right.key),
    );
    return {
      status: "ready",
      instances: instances.map((record) =>
        first(
          this.firstInstance,
          record.key,
          this.instances.intern(record, instanceFields(record)),
        ),
      ),
      slots: usage.slots.map((record) =>
        first(
          this.firstSlot,
          record.key,
          this.slots.intern(record, slotFields(record)),
        ),
      ),
      ranges: usage.ranges.map((record) =>
        this.ranges.intern(record, rangeFields(record)),
      ),
    };
  }

  /** The table, after every view of the file named its records. */
  records(): DetailRecords {
    const instance = (key: string) => positionOf(this.firstInstance, key);
    const slot = (key: string) => positionOf(this.firstSlot, key);
    const owner = (input: ComponentInputOwner): DetailInputOwner =>
      input.kind === "instance"
        ? { kind: "instance", instance: instance(input.instanceKey) }
        : { kind: "entry" };
    const target = (value: ComponentRangeTarget): DetailRangeTarget =>
      value.kind === "instance"
        ? { kind: "instance", instance: instance(value.instanceKey) }
        : value.kind === "slot"
          ? { kind: "slot", slot: slot(value.slotKey) }
          : { kind: "root" };
    return {
      instances: this.instances.records.map((record) => ({
        id: record.id,
        componentId: record.componentId,
        owner: owner(record.owner),
        ...(record.slotKey === undefined ? {} : { slot: slot(record.slotKey) }),
        props: record.props,
      })),
      slots: this.slots.records.map((record) => ({
        instance: instance(record.instanceKey),
        name: record.name,
        owner: owner(record.owner),
        ...(record.sourceSlotKey === undefined
          ? {}
          : { sourceSlot: slot(record.sourceSlotKey) }),
      })),
      ranges: this.ranges.records.map((record) => ({
        id: record.id,
        target: target(record.target),
        ...(record.parentId === undefined ? {} : { parentId: record.parentId }),
      })),
    };
  }
}

/** Distinct records in first-seen order, each found again by its fields. */
class Interned<T> {
  readonly records: T[] = [];
  private readonly positions = new Map<string, number>();

  intern(record: T, fields: string): number {
    const found = this.positions.get(fields);
    if (found !== undefined) return found;
    this.positions.set(fields, this.records.length);
    return this.records.push(record) - 1;
  }
}

function instanceFields(record: ComponentInstanceRecord): string {
  const { key, id, componentId, owner, slotKey, props, propsKey } = record;
  const names = Object.keys(props).sort();
  return JSON.stringify([
    key,
    id,
    componentId,
    ownerFields(owner),
    slotKey ?? null,
    names.map((name) => [name, props[name]]),
    propsKey,
  ]);
}

function slotFields(record: ComponentSlotRecord): string {
  const { key, instanceKey, name, owner, sourceSlotKey } = record;
  return JSON.stringify([
    key,
    instanceKey,
    name,
    ownerFields(owner),
    sourceSlotKey ?? null,
  ]);
}

function rangeFields({ id, target, parentId }: ComponentRangeRecord): string {
  const targetKey =
    target.kind === "instance"
      ? target.instanceKey
      : target.kind === "slot"
        ? target.slotKey
        : null;
  return JSON.stringify([id, target.kind, targetKey, parentId ?? null]);
}

function ownerFields(owner: ComponentInputOwner): readonly unknown[] {
  return [owner.kind, owner.kind === "instance" ? owner.instanceKey : null];
}

function compareKeys(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Keep the position of the first table record that holds `key`. */
function first(
  positions: Map<string, number>,
  key: string,
  position: number,
): number {
  if (!positions.has(key)) positions.set(key, position);
  return position;
}

function positionOf(positions: ReadonlyMap<string, number>, key: string) {
  const position = positions.get(key);
  if (position === undefined)
    throw new Error(
      `A usage record names the key ${key}, which no record of the file holds`,
    );
  return position;
}
