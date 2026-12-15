/**
 * Expected instance, slot and props keys from Node's SHA-256 over the
 * protocol preimages, an implementation that the viewer's decoder does not use.
 */

import { createHash } from "node:crypto";

import type { ComponentWireValue } from "@mokly/model";

function digest(preimage: readonly unknown[]): string {
  return createHash("sha256").update(JSON.stringify(preimage)).digest("hex");
}

/** The key of an instance that the entry owns, in an optional slot. */
export function entryInstanceKey(id: string, slotKey?: string): string {
  return digest(["mokly-instance-v1", "entry", null, slotKey ?? null, id]);
}

/** The key of an instance that another instance owns, in an optional slot. */
export function ownedInstanceKey(
  ownerKey: string,
  id: string,
  slotKey?: string,
): string {
  return digest([
    "mokly-instance-v1",
    "instance",
    ownerKey,
    slotKey ?? null,
    id,
  ]);
}

/** The key of a slot of a receiving instance. */
export function expectedSlotKey(instanceKey: string, name: string): string {
  return digest(["mokly-slot-v1", instanceKey, name]);
}

/** The props digest of fields that the caller lists in UTF-16 name order. */
export function expectedPropsKey(
  fields: readonly (readonly [string, ComponentWireValue])[],
): string {
  return digest(["object", fields]);
}
