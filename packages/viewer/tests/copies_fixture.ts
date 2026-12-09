/**
 * A page whose Badge renders in two places, one copy in a Panel's slot and
 * one in a Frame's slot, with the keys that the viewer computes when it reads
 * a family file and the map's real tag checksum, on a registry frame whose
 * mount records each scroll; and the same page whose later copy holds no
 * element.
 */

import type { ElementMapV1 } from "@mokly/model";

import {
  entryInstanceKey,
  expectedSlotKey,
  ownedInstanceKey,
} from "./expected_keys.js";
import {
  addFrame,
  atMapUrl,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import {
  elementMap,
  inst,
  instance,
  ranges,
  readyUsage,
  slot,
  slotOf,
  type ReadyUsage,
} from "./layers_fixture.js";

export const CARD = entryInstanceKey("main");
export const PANEL = ownedInstanceKey(CARD, "outer");
export const FRAME = ownedInstanceKey(CARD, "inner");
export const PANEL_SLOT = expectedSlotKey(PANEL, "children");
export const FRAME_SLOT = expectedSlotKey(FRAME, "children");
export const BADGE = entryInstanceKey("new", PANEL_SLOT);

export function checkedCopiesPage(): { usage: ReadyUsage; map: ElementMapV1 } {
  const pageRanges = ranges(
    [inst(CARD)],
    [inst(PANEL), 0],
    [slotOf(PANEL_SLOT), 1],
    [inst(BADGE), 2],
    [inst(FRAME), 0],
    [slotOf(FRAME_SLOT), 4],
    [inst(BADGE), 5],
  );
  const map = elementMap(pageRanges, [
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
    // The FNV-1a tag checksum of article, div, b, div, and b.
    map: { ...map, tagChecksum: 3962738447 },
  };
}

/**
 * The same page, where the Badge's later copy in the Frame's slot renders
 * only text, so it holds no element. The map records its place: the first
 * child of the Frame's own `div`, before the `i` that the slot holds after
 * it.
 */
export function textCopyPage(): { usage: ReadyUsage; map: ElementMapV1 } {
  const { usage } = checkedCopiesPage();
  const map = elementMap(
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
  // The FNV-1a tag checksum of article, div, b, div, and i.
  return { usage, map: { ...map, tagChecksum: 2006448287 } };
}

/** A registry frame of the page, whose mount records its scrolls. */
export function copiesFrame() {
  const page = checkedCopiesPage();
  const keyScrolls: string[] = [];
  const elementScrolls: number[] = [];
  const mounted = elementMount();
  mounted.scrollTo = async (key) => {
    keyScrolls.push(key);
  };
  mounted.scrollToElement = async (element) => {
    elementScrolls.push(element);
  };
  const { registry } = elementRegistry((url) => atMapUrl(url, page.map));
  const { session } = addFrame(registry, { mounted, usage: page.usage });
  return { page, registry, session, keyScrolls, elementScrolls };
}
