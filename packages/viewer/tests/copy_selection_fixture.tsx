/**
 * A component page whose Toolbar renders its slot twice, so the Badge in
 * that slot has the copies `r-3` and `r-5`, in a live shell with the canvas
 * selection and the selection view of its variant set. The frame's mount
 * records each key scroll, and it answers each boundary list request with
 * the list that the test gives at that moment. With layers, the frame lists
 * them, so the frame can have element details; without, its list rejects.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";
import type { Dispatch, ReactNode } from "react";

import type {
  ElementLayers,
  FrameAdapter,
  FrameMount,
  InstanceBoundary,
} from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { useCanvasActiveFrame } from "../src/shell/canvas_active_frame.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasSelectionAction } from "../src/shell/canvas_selection.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
  type WorkspaceCanvasSelection,
} from "../src/shell/use_canvas_selection.js";
import { useWorkspaceSelection } from "../src/shell/workspace_selection_view.js";

import {
  canvasPlans,
  readerEvents,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { workspace } from "./canvas_workspace_fixture.js";
import { flush } from "./data_fakes.js";
import { elementMount } from "./frame_elements_fixture.js";
import {
  elementLayers,
  inst,
  instance,
  ranges,
  root,
  slot,
  slotOf,
} from "./layers_fixture.js";
import { NO_EDITS } from "./layers_input_fixture.js";

export const [TOOLBAR, BADGE, CHILDREN] = ["7", "8", "9"].map((digit) =>
  digit.repeat(64),
) as [string, string, string];
export const WORKSPACE = workspace("components/action", true);
export const BOX = { x: 30, y: 60, width: 40, height: 20 };

/** The boundary list of a frame where only the Badge's copy `shown` has a box. */
export function badgeShows(shown: "r-3" | "r-5"): InstanceBoundary[] {
  return [
    {
      key: BADGE,
      ranges: ["r-3", "r-5"].map((id) => ({
        id,
        boxes: id === shown ? [BOX] : [],
      })),
    },
    { key: TOOLBAR, ranges: [{ id: "r-1", boxes: [BOX] }] },
  ];
}

const COPY_RANGES = ranges(
  [root()],
  [inst(TOOLBAR), 0],
  [slotOf(CHILDREN), 1],
  [inst(BADGE), 2],
  [slotOf(CHILDREN), 1],
  [inst(BADGE), 4],
);

/**
 * The page's layers: the Toolbar's `div` (1) holds a `b` of each Badge copy,
 * `b` (2) and `b` (3), by session id.
 */
export const COPY_LAYERS: ElementLayers = elementLayers(COPY_RANGES, [
  ["div", null, 1],
  ["b", 0, 3],
  ["b", 0, 5],
]);

function copyPlan(): CanvasFramePlan {
  const [base] = canvasPlans("components/action");
  assert.ok(base?.preview?.usage);
  const usage = {
    ...base.preview.usage,
    instances: [
      instance(TOOLBAR, "components/toolbar", "top"),
      instance(BADGE, "components/badge", "new", undefined, CHILDREN),
    ],
    slots: [slot(CHILDREN, TOOLBAR, "children")],
    ranges: COPY_RANGES,
  };
  return { ...base, preview: { ...base.preview, usage } };
}

/** What the test reads of the shell after each step. */
export interface Seen {
  dispatch?: Dispatch<CanvasSelectionAction>;
  picks?: WorkspaceCanvasSelection;
  registry?: ShellFrameRegistry | undefined;
  views?: ReturnType<typeof useWorkspaceSelection>;
}

function Root({
  children,
  plan,
}: {
  children: ReactNode;
  plan: CanvasFramePlan;
}) {
  const root = useShellRoot();
  return (
    <div ref={root?.ref}>
      <CanvasLiveFrame
        hasDarkFragments={false}
        plan={plan}
        size={DESKTOP_FRAME_SIZE}
      />
      {children}
    </div>
  );
}

function CopySelection({ plan, seen }: { plan: CanvasFramePlan; seen: Seen }) {
  const [state, dispatch] = useCanvasSelectionState("entry", undefined);
  seen.dispatch = dispatch;
  seen.registry = useOptionalShellFrameRegistry();
  const picks = useCanvasSelection({
    dispatch,
    plans: [plan],
    routed: {
      compact: false,
      path: "components/action",
      preview: "light",
      savedVariant: false,
      scheme: "light",
    },
    mode: () => "inspect",
    set: true,
    state,
  });
  seen.picks = picks;
  // The canvas's Escape steps the selection up, as the canvas stage asks.
  useCanvasActiveFrame(false, "components/action", picks.escape);
  seen.views = useWorkspaceSelection({
    comparing: false,
    owner: "entry",
    data: WORKSPACE,
    frames: [plan],
    chooseFrame: (frame) => picks.selectFrame(frame.key),
    picks,
    edited: NO_EDITS,
    previewViews: [],
    tab: "inspect",
    wide: true,
  });
  return null;
}

/** Lay out every frame as shown, 320 by 240 pixels at scale 1. */
function layout(t: TestContext): void {
  document.documentElement.style.visibility = "visible";
  t.mock.method(HTMLElement.prototype, "getBoundingClientRect", () => {
    return new DOMRect(0, 0, 320, 240);
  });
  t.mock.getter(HTMLIFrameElement.prototype, "offsetWidth", () => 320);
  t.mock.getter(HTMLIFrameElement.prototype, "offsetHeight", () => 240);
  t.mock.method(HTMLIFrameElement.prototype, "getClientRects", () => ({
    length: 1,
    item: () => null,
  }));
}

/**
 * Render the page; `list` answers each boundary list request, and the frame
 * lists `layers` as its layers, or rejects each list without them.
 */
export async function renderCopies(
  t: TestContext,
  list: () => Promise<readonly InstanceBoundary[]>,
  search = "",
  layers?: ElementLayers,
) {
  // The view unmounts before the DOM goes, as the hooks run in this order.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  layout(t);
  const plan = copyPlan();
  const scrolls: string[] = [];
  let mount: FrameMount | undefined;
  const adapter: FrameAdapter = {
    async mount(frame, view) {
      mount = { ...view, onEvent: readerEvents(frame, view) };
      const mounted = elementMount(async () => {
        if (layers) return layers;
        throw new FrameError("unavailable");
      });
      mounted.listInstanceBoundaries = list;
      mounted.scrollTo = async (key) => {
        scrolls.push(key);
      };
      return mounted;
    },
  };
  const seen: Seen = {};
  // The shell reads its route again from the address of the document.
  window.history.replaceState(null, "", `/view/${plan.entry.path}/${search}`);
  const view = renderInShell(
    adapter,
    plan.entry.path,
    <Root plan={plan}>
      <CopySelection plan={plan} seen={seen} />
    </Root>,
    search,
  );
  unmount = view.unmount;
  await act(flush);
  const registry = seen.registry;
  assert.ok(registry);
  const session = registry.values()[0];
  assert.ok(session);
  const escape = () =>
    act(() => mount?.onEvent?.({ type: "canvas-key", key: "escape" }));
  return { escape, plan, registry, scrolls, seen, session };
}
