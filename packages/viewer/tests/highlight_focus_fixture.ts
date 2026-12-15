/**
 * A hand-worked page for the tests of the highlight's depth, like Welcome's:
 * the entry writes the Navigation, the Toolbar, and a Badge in the Toolbar's
 * slot; the Toolbar writes and holds its two Actions, and the Navigation its
 * Link. The canvas selection's frame is `phone`.
 */

import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import type { ShellFrameRegistry } from "../src/shell/frame_registry.js";

import { sessionFixture } from "./frame_inspection_fixture.js";
import {
  elementLayers,
  inst,
  instance,
  pageLayers,
  ranges,
  readyUsage,
  slot,
  slotOf,
} from "./layers_fixture.js";

export const [NAVIGATION, TOOLBAR, PRIMARY, SECONDARY, BADGE, LINK] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
].map((digit) => digit.repeat(64)) as [
  string,
  string,
  string,
  string,
  string,
  string,
];
const CHILDREN = "7".repeat(64);

const PAGE_RANGES = ranges(
  [inst(NAVIGATION)],
  [inst(TOOLBAR)],
  [inst(PRIMARY), 1],
  [inst(SECONDARY), 1],
  [slotOf(CHILDREN), 1],
  [inst(BADGE), 4],
  [inst(LINK), 0],
);

export const PAGE = readyUsage({
  instances: [
    instance(NAVIGATION, "components/navigation", "main"),
    instance(TOOLBAR, "components/toolbar", "toolbar"),
    instance(PRIMARY, "components/action", "primary", TOOLBAR),
    instance(SECONDARY, "components/action", "secondary", TOOLBAR),
    instance(BADGE, "components/badge", "new", undefined, CHILDREN),
    instance(LINK, "components/link", "home", NAVIGATION),
  ],
  slots: [slot(CHILDREN, TOOLBAR, "children")],
  ranges: PAGE_RANGES,
});

/**
 * The page's layers: the Toolbar's heading, the first Action's label, a
 * paragraph of the entry, and the paragraph in the Toolbar's slot, with the
 * session ids 1 to 4.
 */
export const LAYERS = pageLayers(
  PAGE,
  elementLayers(PAGE_RANGES, [
    ["h2", null, 1],
    ["span.label", null, 2],
    ["p", null, null],
    ["p.slotted", null, 4],
  ]),
);

/** The instances of the outermost depth: those that the entry writes. */
export const OUTERMOST = [NAVIGATION, TOOLBAR, BADGE];

/** The instances that the Toolbar holds, through its slot too. */
export const TOOLBAR_DEPTH = [PRIMARY, SECONDARY, BADGE];

/**
 * A ready session of the page with the entry path `id`, which records each
 * presentation of its frame.
 */
export function pageSession(
  registry: ShellFrameRegistry,
  id: string,
): ReturnType<typeof sessionFixture> {
  const session = sessionFixture(registry, id);
  session.usage = PAGE;
  return session;
}

export const selectedInstance = (
  key: string,
  copy?: string,
): CanvasSelected => ({ kind: "instance", frame: "phone", key, copy });

export const selectedElement = (element: number): CanvasSelected => ({
  kind: "element",
  frame: "phone",
  element,
});
