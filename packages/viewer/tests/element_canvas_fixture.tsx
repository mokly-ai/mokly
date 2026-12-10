/**
 * A page with element details on a canvas frame in a live shell. By default
 * the page is `checkedPage`: a Toolbar whose slot holds an Action that the
 * entry writes, with the elements `main` (0), `div.toolbar` (1), `p` (2), and
 * `button.action` (3). The frame mounts with element methods and records
 * each choice of its wheel, the shell reads the page's map, and the canvas
 * selection follows the frame under the rules of a tab that the test gives.
 * The test can render the canvas again under the rules of another tab. The
 * frame stands on a canvas whose Escape steps the selection up, as the canvas
 * stage asks the workspace. The test reads the box of the selection and the
 * hover outline of the canvas. `renderElementShell` renders another body
 * around the same frame, such as a workspace's selection views, can narrow
 * the shell to the compact layout, and can stand the page on another frame of
 * the Action's variant set, such as its `Default` row's, while the route stays
 * on the Action.
 */

import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";
import { useMemo, type ReactNode } from "react";

import type { FrameAdapter, FrameEvent, FrameMount } from "@mokly/frame";
import type { ElementMapV1 } from "@mokly/model";

import {
  CanvasActiveFrameContext,
  useCanvasActiveFrame,
} from "../src/shell/canvas_active_frame.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import type { CanvasHoverOutline } from "../src/shell/canvas_hover_reader.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasMode } from "../src/shell/canvas_modes.js";
import type { BoxReading } from "../src/shell/frame_box_reader.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { NARROW_SHELL } from "../src/shell/layout_breakpoint.js";
import { useShellRoot } from "../src/shell/root_context.js";
import { useSelectionBoxModel } from "../src/shell/selection_box_model.js";
import { useCanvasHover } from "../src/shell/use_canvas_hover.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
  type WorkspaceCanvasSelection,
} from "../src/shell/use_canvas_selection.js";

import {
  canvasPlans,
  ORIGIN,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import { atMapUrl, elementMount } from "./frame_elements_fixture.js";
import { checkedPage, type ReadyUsage } from "./layers_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";

/** The variant set whose canvas frames the page stands on, and its route. */
const SET = "components/action";

export const PAGE = checkedPage();
export const [TOOLBAR, ACTION] = PAGE.usage.instances.map(({ key }) => key) as [
  string,
  string,
];

/**
 * The page's usage without its instances. Its ranges then name keys that no
 * instance has, so the frame's usage check rejects it as malformed.
 */
export const MALFORMED_USAGE: ReadyUsage = { ...PAGE.usage, instances: [] };

/** What the test reads of the shell after each step. */
export interface Seen {
  /** The hover outline of the canvas. */
  hover?: CanvasHoverOutline | undefined;
  picks?: WorkspaceCanvasSelection;
  /** The box of the canvas selection on its frame. */
  reading?: BoxReading | undefined;
  registry?: ShellFrameRegistry | undefined;
}

function pagePlan(page: { usage: ReadyUsage }, frame: string): CanvasFramePlan {
  const base = canvasPlans(SET).find((plan) => plan.label === frame);
  assert.ok(base?.preview?.usage, frame);
  const usage = { ...base.preview.usage, ...page.usage };
  return { ...base, preview: { ...base.preview, usage } };
}

/** The frame on its canvas, with the canvas selection of a tab. */
function Canvas({
  mode,
  plan,
  seen,
}: {
  mode: CanvasMode;
  plan: CanvasFramePlan;
  seen: Seen;
}) {
  const root = useShellRoot();
  const [state, dispatch] = useCanvasSelectionState(undefined);
  seen.registry = useOptionalShellFrameRegistry();
  // The workspace's frames keep their identity between renders.
  const plans = useMemo(() => [plan], [plan]);
  const picks = useCanvasSelection({
    dispatch,
    mode: () => mode,
    plans,
    routed: {
      compact: false,
      path: plan.entry.path,
      preview: "light",
      savedVariant: false,
      scheme: "light",
    },
    set: false,
    state,
  });
  seen.picks = picks;
  const selected = state.selected;
  seen.reading = useSelectionBoxModel(
    seen.registry,
    selected && picks.sessions.get(selected.frame),
    selected,
  );
  seen.hover = useCanvasHover({
    mode,
    selected,
    sessions: picks.sessions,
    titles: TITLES,
  });
  const active = useCanvasActiveFrame(false, plan.entry.path, picks.escape);
  return (
    <div ref={root?.ref}>
      <CanvasActiveFrameContext value={active.context}>
        <CanvasLiveFrame
          hasDarkFragments={false}
          plan={{ ...plan, selected: selected?.frame === plan.key }}
          size={DESKTOP_FRAME_SIZE}
        />
      </CanvasActiveFrameContext>
    </div>
  );
}

/** Lay out every frame as shown, 320 by 240 pixels at scale 1. */
export function layout(t: TestContext): void {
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

/** The page of a shell's frame, its runtime check, and its mount's shape. */
export interface ElementShellOptions {
  check?: () => Promise<void>;
  /** The label of the set's frame that the page stands on. */
  frame?: string;
  /** Whether the shell is narrower than the layout breakpoint, as a phone. */
  narrow?: boolean;
  page?: { usage: ReadyUsage; map: ElementMapV1 };
  shape?: (mounted: ReturnType<typeof elementMount>) => void;
}

/**
 * Render `body` around the frame of `page` in a live shell, whose runtime
 * check answers `check`, and whose mount `shape` can change, such as to
 * answer its measurements. The body records the shell's registry in `seen`.
 * `scrolls` records each later choice of whether the frame forwards its
 * wheel: false once the frame is active, true once it is not.
 */
export async function renderElementShell<S extends Seen>(
  t: TestContext,
  {
    check = async () => undefined,
    frame = "Action · Light",
    narrow = false,
    page = PAGE,
    shape = () => undefined,
  }: ElementShellOptions,
  seen: S,
  body: (plan: CanvasFramePlan) => ReactNode,
) {
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  layout(t);
  if (narrow)
    t.mock.method(window, "matchMedia", (query: string) => ({
      matches: query === NARROW_SHELL,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  const plan = pagePlan(page, frame);
  const scrolls: boolean[] = [];
  let mount: FrameMount | undefined;
  const adapter: FrameAdapter = {
    async mount(_frame, view) {
      mount = view;
      const mounted = elementMount(check);
      mounted.canvasScroll = async (forward) => {
        scrolls.push(forward);
      };
      shape(mounted);
      return mounted;
    },
  };
  const environment = {
    baseUrl: ORIGIN,
    fetch: async (input: RequestInfo | URL) =>
      atMapUrl(String(input), page.map),
    delivery: () => ({ kind: "live" }) as const,
  };
  const view = renderInShell(adapter, SET, body(plan), "", environment);
  unmount = view.unmount;
  await act(flush);
  const registry = seen.registry;
  assert.ok(registry);
  const session = registry.values()[0];
  assert.ok(session);
  const emit = (event: FrameEvent) => act(() => mount?.onEvent?.(event));
  const selected = () => seen.picks?.state.selected;
  return {
    container: view.container,
    emit,
    plan,
    registry,
    /** Render the body that `next` gives in place of the first body. */
    rerender: (next: (plan: CanvasFramePlan) => ReactNode) =>
      view.rerender(next(plan)),
    scrolls,
    selected,
    session,
  };
}

/** Render the frame of a page on its canvas, with the selection of `mode`. */
export async function renderElementCanvas(
  t: TestContext,
  {
    mode = "inspect",
    ...options
  }: ElementShellOptions & { mode?: CanvasMode } = {},
) {
  const seen: Seen = {};
  const canvas = (tab: CanvasMode) => (plan: CanvasFramePlan) => (
    <Canvas mode={tab} plan={plan} seen={seen} />
  );
  const shell = await renderElementShell(t, options, seen, canvas(mode));
  const hovered = () => seen.hover;
  /** Render the canvas again under the rules of another tab. */
  const showTab = (tab: CanvasMode) => shell.rerender(canvas(tab));
  return { ...shell, hovered, seen, showTab };
}
