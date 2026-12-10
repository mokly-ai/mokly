import type {
  ComponentRangeRecord,
  InstancePosition,
  RangePosition,
  SlotPosition,
} from "@mokly/model";

import type { InstanceNode, SlotNode } from "../src/catalogue/detail_keys.js";
import {
  instanceAt,
  rangeAt,
  slotAt,
} from "../src/catalogue/detail_positions.js";

declare const instances: readonly InstanceNode[];
declare const slots: readonly SlotNode[];
declare const ranges: readonly ComponentRangeRecord[];
declare const instancePosition: InstancePosition;
declare const slotPosition: SlotPosition;
declare const rangePosition: RangePosition;

const instance: InstanceNode = instanceAt(instances, instancePosition);
const slot: SlotNode = slotAt(slots, slotPosition);
const range = rangeAt(ranges, rangePosition);

// @ts-expect-error A slot position belongs to the slot table.
const wrongPosition = instanceAt(instances, slotPosition);

// @ts-expect-error An instance lookup requires a branded instance position.
const plainNumber = instanceAt(instances, 0);

// @ts-expect-error An instance lookup requires the instance table.
const wrongTable = instanceAt(slots, instancePosition);

void [instance, slot, range, wrongPosition, plainNumber, wrongTable];
