import type { ComponentInputOwner, ComponentWireValue } from "@mokly/model";

import { sha256 } from "../data/sha256.js";

const INSTANCE_KEY_DOMAIN = "mokly-instance-v1";
const SLOT_KEY_DOMAIN = "mokly-slot-v1";

export function instanceKey(
  owner: ComponentInputOwner,
  slot: string | undefined,
  id: string,
): string {
  return digest([
    INSTANCE_KEY_DOMAIN,
    owner.kind,
    owner.kind === "instance" ? owner.instanceKey : null,
    slot ?? null,
    id,
  ]);
}
export function slotKey(instance: string, name: string): string {
  return digest([SLOT_KEY_DOMAIN, instance, name]);
}
/**
 * The props digest under the material encoding: one object whose fields are
 * the wire props, with the names in UTF-16 order and each value as given.
 */
export function propsKey(
  props: Readonly<Record<string, ComponentWireValue>>,
): string {
  return digest([
    "object",
    Object.keys(props)
      .sort()
      .map((name) => [name, props[name]]),
  ]);
}
function digest(value: readonly unknown[]): string {
  return sha256(JSON.stringify(value));
}
