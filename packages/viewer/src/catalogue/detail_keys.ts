/** Compute the instance and slot keys of a detail file's record table. */

import type {
  ComponentInputOwner,
  DetailInstanceRecord,
  DetailSlotRecord,
} from "@mokly/model";

import { instanceKey, slotKey } from "../components/keys.js";

type Mark = "new" | "visiting" | "done";

/** An instance record, with the owner instance and the slot that its key reads. */
export interface InstanceNode {
  readonly table: "instance";
  readonly position: number;
  readonly record: DetailInstanceRecord;
  owner?: InstanceNode;
  slot?: SlotNode;
  mark: Mark;
  key: string;
}

/**
 * A slot record, with the receiving instance that its key reads, and the owner
 * instance and the source slot that its record names. No key reads these two,
 * but the walk follows them, so that a cycle through them stops it.
 */
export interface SlotNode {
  readonly table: "slot";
  readonly position: number;
  readonly record: DetailSlotRecord;
  readonly instance: InstanceNode;
  owner?: InstanceNode;
  sourceSlot?: SlotNode;
  mark: Mark;
  key: string;
}

export type KeyNode = InstanceNode | SlotNode;

/** A node on the walk's own stack, and the next of its inputs to visit. */
interface Step {
  readonly node: KeyNode;
  readonly inputs: readonly KeyNode[];
  next: number;
}

/**
 * Compute each key after the keys of its inputs, with an own stack in place
 * of recursion. The inputs of a record are the records that its positions
 * name, so the walk stops on every cycle of positions. On a cycle, stop and
 * give its records, from the first record of the cycle back to that record.
 */
export function computeKeys(nodes: readonly KeyNode[]): KeyNode[] | undefined {
  for (const start of nodes) {
    if (start.mark !== "new") continue;
    start.mark = "visiting";
    const path = [step(start)];
    for (let top = path.at(-1); top !== undefined; top = path.at(-1)) {
      const input = top.inputs[top.next++];
      if (input === undefined) {
        top.node.key = keyOf(top.node);
        top.node.mark = "done";
        path.pop();
      } else if (input.mark === "visiting") {
        const from = path.findIndex(({ node }) => node === input);
        return [...path.slice(from).map(({ node }) => node), input];
      } else if (input.mark === "new") {
        input.mark = "visiting";
        path.push(step(input));
      }
    }
  }
  return undefined;
}

/** The input owner of an instance, after its owner instance has its key. */
export function inputOwner(
  owner: InstanceNode | undefined,
): ComponentInputOwner {
  return owner === undefined
    ? { kind: "entry" }
    : { kind: "instance", instanceKey: owner.key };
}

/**
 * A node and its inputs: the owner and the slot of an instance, and the
 * receiving instance, the owner and the source slot of a slot.
 */
function step(node: KeyNode): Step {
  const inputs =
    node.table === "slot"
      ? [node.instance, node.owner, node.sourceSlot]
      : [node.owner, node.slot];
  return {
    node,
    inputs: inputs.filter((input) => input !== undefined),
    next: 0,
  };
}

function keyOf(node: KeyNode): string {
  if (node.table === "slot")
    return slotKey(node.instance.key, node.record.name);
  return instanceKey(inputOwner(node.owner), node.slot?.key, node.record.id);
}
