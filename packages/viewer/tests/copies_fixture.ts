/**
 * A page whose Badge renders in two places, one copy in a Panel's slot and
 * one in a Frame's slot, with the keys that the viewer computes when it reads
 * a family file, on a registry frame whose mount lists the page's layers and
 * records each scroll; and the same page whose later copy holds no element.
 */

import {
  entryInstanceKey,
  expectedSlotKey,
  ownedInstanceKey,
} from "./expected_keys.js";
import {
  addFrame,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import {
  elementLayers,
  inst,
  instance,
  ranges,
  readyUsage,
  slot,
  slotOf,
} from "./layers_fixture.js";
import type { LayersPage } from "./layers_pages_fixture.js";

export const CARD = entryInstanceKey("main");
export const PANEL = ownedInstanceKey(CARD, "outer");
export const FRAME = ownedInstanceKey(CARD, "inner");
export const PANEL_SLOT = expectedSlotKey(PANEL, "children");
export const FRAME_SLOT = expectedSlotKey(FRAME, "children");
export const BADGE = entryInstanceKey("new", PANEL_SLOT);

export function listedCopiesPage(): LayersPage {
  const pageRanges = ranges(
    [inst(CARD)],
    [inst(PANEL), 0],
    [slotOf(PANEL_SLOT), 1],
    [inst(BADGE), 2],
    [inst(FRAME), 0],
    [slotOf(FRAME_SLOT), 4],
    [inst(BADGE), 5],
  );
  const list = elementLayers(pageRanges, [
    ["article", null, 0],
    ["div", 0, 1],
    ["b", 1, 3],
    ["div", 0, 4],
    ["b", 3, 6],
  ]);
  return {
    usage: readyUsage({
      instances: [
        instance(CARD, "components/card", "main"),
        instance(PANEL, "components/panel", "outer", CARD),
        instance(FRAME, "components/frame", "inner", CARD),
        instance(BADGE, "components/badge", "new", undefined, PANEL_SLOT),
      ].sort((left, right) => left.key.localeCompare(right.key)),
      slots: [
        slot(PANEL_SLOT, PANEL, "children", CARD),
        slot(FRAME_SLOT, FRAME, "children", CARD),
      ],
      ranges: pageRanges,
    }),
    list,
  };
}

/**
 * The same page, where the Badge's later copy in the Frame's slot renders
 * only text, so it holds no element. The list gives its place: the first
 * child of the Frame's own `div`, before the `i` that the slot holds after
 * it.
 */
export function textCopyPage(): LayersPage {
  const { usage } = listedCopiesPage();
  const list = elementLayers(
    usage.ranges,
    [
      ["article", null, 0],
      ["div", 0, 1],
      ["b", 1, 3],
      ["div", 0, 4],
      ["i", 3, 5],
    ],
    { 6: [3, 0] },
  );
  return { usage, list };
}

/** A registry frame of the page, whose mount records its scrolls. */
export function copiesFrame() {
  const page = listedCopiesPage();
  const keyScrolls: string[] = [];
  const elementScrolls: number[] = [];
  const mounted = elementMount(async () => page.list);
  mounted.scrollTo = async (key) => {
    keyScrolls.push(key);
  };
  mounted.scrollToElement = async (element) => {
    elementScrolls.push(element);
  };
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, { mounted, usage: page.usage });
  return { page, registry, session, keyScrolls, elementScrolls };
}
