/** Read the wire detail and decode its record table for shell consumers. */

import type {
  CatalogueUsage,
  ComponentInputOwner,
  ComponentInstanceRecord,
  ComponentRangeRecord,
  ComponentSlotRecord,
  DetailFileUsage,
  DetailInputOwner,
  DetailInstanceRecord,
  DetailRecords,
  EntryDetail,
  EntryDetailV5,
  EntryDetailVersion,
} from "@mokly/model";

import { record } from "../components/data.js";
import { propsKey } from "../components/keys.js";

import {
  computeKeys,
  inputOwner,
  type InstanceNode,
  type KeyNode,
  type SlotNode,
} from "./detail_keys.js";
import { decodeMembers } from "./detail_members.js";
import type { FetchedJson } from "./sources.js";
import { MoklyVersionError } from "./version_error.js";

/** The only entry detail number this viewer reads. */
export const ENTRY_DETAIL_VERSION: EntryDetailVersion = 5;

/** The receiver checks content. Delivery fences bind this copy to its index. */
export function readEntryDetail(value: unknown): EntryDetailV5 {
  return structuredClone(checkEntryDetail(value));
}

/** Adopt the parsed detail. The caller must hold the only reference to it. */
export function adoptFetchedEntryDetail(value: FetchedJson): EntryDetailV5 {
  return checkEntryDetail(value);
}

function checkEntryDetail(value: unknown): EntryDetailV5 {
  const version = record(value) ? value.schemaVersion : undefined;
  if (version !== ENTRY_DETAIL_VERSION)
    throw new MoklyVersionError("detail", version, ENTRY_DETAIL_VERSION);
  return value as EntryDetailV5;
}

/**
 * Decode the members in file order, each view with its own usage. The views
 * that hold one decoded record share it: one slot and one range record for
 * each table record, and one instance record for each table record and order.
 * Each instance shares the props of its table record.
 */
export function decodeEntryDetail(value: EntryDetailV5): EntryDetail[] {
  const file = checkEntryDetail(value);
  const table = recordTable(file.records);
  return decodeMembers(file, (usage) => viewUsage(table, usage));
}

/** A table position that the file cannot decode, or a cycle of positions. */
export class DetailPositionError extends Error {}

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

/**
 * The owner instance that an instance or slot record names, or `undefined`
 * when the entry owns the record. Only the instance table holds owners.
 */
function ownerAt(
  instances: readonly InstanceNode[],
  owner: DetailInputOwner,
): InstanceNode | undefined {
  return owner.kind === "instance"
    ? recordAt(instances, owner.instance)
    : undefined;
}

/** One instance record of the table, with the fields computed once for it. */
interface TableInstance {
  readonly record: DetailInstanceRecord;
  readonly key: string;
  readonly owner: ComponentInputOwner;
  readonly slotKey: string | undefined;
  readonly propsKey: string;
  /** The owner key and slot key, the scope in which a view counts orders. */
  readonly scope: string;
  /** The decoded record for each order that a view gives this record. */
  readonly orders: Map<number, ComponentInstanceRecord>;
}

/** Each table record decoded once, by position. */
interface RecordTable {
  readonly instances: readonly TableInstance[];
  readonly slots: readonly ComponentSlotRecord[];
  readonly ranges: readonly ComponentRangeRecord[];
}

function recordTable(records: DetailRecords): RecordTable {
  const { instances, slots } = keyNodes(records);
  const keyAt = (table: readonly KeyNode[], position: unknown) =>
    recordAt(table, position).key;
  return {
    instances: instances.map(({ record, key, owner, slot }) => ({
      record,
      key,
      owner: inputOwner(owner),
      slotKey: slot?.key,
      propsKey: propsKey(record.props),
      scope: `${owner?.key ?? ""}/${slot?.key ?? ""}`,
      orders: new Map(),
    })),
    slots: slots.map(({ record, key, instance, owner, sourceSlot }) => ({
      key,
      instanceKey: instance.key,
      name: record.name,
      owner: inputOwner(owner),
      ...(sourceSlot === undefined ? {} : { sourceSlotKey: sourceSlot.key }),
    })),
    ranges: records.ranges.map(({ id, target, parentId }) => ({
      id,
      target:
        target.kind === "instance"
          ? { kind: "instance", instanceKey: keyAt(instances, target.instance) }
          : target.kind === "slot"
            ? { kind: "slot", slotKey: keyAt(slots, target.slot) }
            : { kind: "root" },
      ...(parentId === undefined ? {} : { parentId }),
    })),
  };
}

/** A ready view's records, its instances in key order with their view's order. */
function viewUsage(table: RecordTable, usage: DetailFileUsage): CatalogueUsage {
  if (usage.status !== "ready") return { status: usage.status };
  const counts = new Map<string, number>();
  const instances = usage.instances.map((position) => {
    const instance = recordAt(table.instances, position);
    const order = counts.get(instance.scope) ?? 0;
    counts.set(instance.scope, order + 1);
    return orderedInstance(instance, order);
  });
  return {
    status: "ready",
    instances: instances.sort((left, right) =>
      left.key < right.key ? -1 : left.key > right.key ? 1 : 0,
    ),
    slots: usage.slots.map((position) => recordAt(table.slots, position)),
    ranges: usage.ranges.map((position) => recordAt(table.ranges, position)),
  };
}

function orderedInstance(
  instance: TableInstance,
  order: number,
): ComponentInstanceRecord {
  const found = instance.orders.get(order);
  if (found !== undefined) return found;
  const { record } = instance;
  const decoded = {
    key: instance.key,
    id: record.id,
    componentId: record.componentId,
    owner: instance.owner,
    ...(instance.slotKey === undefined ? {} : { slotKey: instance.slotKey }),
    order,
    props: record.props,
    propsKey: instance.propsKey,
  };
  instance.orders.set(order, decoded);
  return decoded;
}

/**
 * Resolve each position of the instance and slot records, then compute every
 * key. The walk follows each of these positions, so it stops on a cycle
 * through any of them.
 */
function keyNodes(records: DetailRecords) {
  const instances = records.instances.map((record, position): InstanceNode => ({
    table: "instance",
    position,
    record,
    mark: "new",
    key: "",
  }));
  const slots = records.slots.map((record, position): SlotNode => ({
    table: "slot",
    position,
    record,
    instance: recordAt(instances, record.instance),
    mark: "new",
    key: "",
  }));
  for (const node of instances) {
    const { owner, slot } = node.record;
    const ownerNode = ownerAt(instances, owner);
    if (ownerNode !== undefined) node.owner = ownerNode;
    if (slot !== undefined) node.slot = recordAt(slots, slot);
  }
  for (const node of slots) {
    const { owner, sourceSlot } = node.record;
    const ownerNode = ownerAt(instances, owner);
    if (ownerNode !== undefined) node.owner = ownerNode;
    if (sourceSlot !== undefined) node.sourceSlot = recordAt(slots, sourceSlot);
  }
  const cycle = computeKeys([...instances, ...slots]);
  if (cycle !== undefined) {
    const names = cycle.map(({ table, position }) => `${table} ${position}`);
    throw new DetailPositionError(
      `Detail records name each other in a cycle: ${names.join(", ")}`,
    );
  }
  return { instances, slots };
}
