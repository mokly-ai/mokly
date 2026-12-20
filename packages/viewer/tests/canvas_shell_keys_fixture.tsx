/**
 * The shell of the canvas key tests: an embedded root that hears the shell's
 * keys, a frame inside it whose document forwards its keys through the fake
 * adapter, and the canvas selection of the Action's variant set, whose
 * Escape the canvas's active frame hears, as on the canvas stage.
 */
import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act } from "@testing-library/react";
import type { ReactNode, RefObject } from "react";

import type { TopBarHandle } from "@mokly/ui/top-bar";

import { useCanvasActiveFrame } from "../src/shell/canvas_active_frame.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasMode } from "../src/shell/canvas_modes.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import {
  useShellKeyAction,
  useShellKeyDown,
} from "../src/shell/shell_key_bindings.js";
import { useShellStore } from "../src/shell/store_context.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
  type WorkspaceCanvasSelection,
} from "../src/shell/use_canvas_selection.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";

/**
 * The root of an embedded shell, which hears the shell's keys, and a frame
 * inside it, whose document forwards its keys through the fake adapter.
 */
export function Root({
  children,
  plan,
}: {
  children: ReactNode;
  plan: CanvasFramePlan;
}) {
  const root = useShellRoot()!;
  const keydown = useShellKeyDown(root.elements.root, useShellStore());
  return (
    <div onKeyDown={(event) => keydown(event.nativeEvent)} ref={root.ref}>
      <CanvasLiveFrame
        hasDarkFragments={false}
        plan={plan}
        size={DESKTOP_FRAME_SIZE}
      />
      {children}
    </div>
  );
}

/** What the test reads of the shell after each step. */
export interface Seen {
  registry?: ShellFrameRegistry | undefined;
  selection?: WorkspaceCanvasSelection;
}

/** The canvas selection of the Action's variant set, as its workspace holds it. */
export function Selection({
  mode,
  plans,
  seen,
}: {
  mode: CanvasMode;
  plans: readonly CanvasFramePlan[];
  seen: Seen;
}) {
  const [state, dispatch] = useCanvasSelectionState(undefined);
  seen.registry = useOptionalShellFrameRegistry();
  const selection = useCanvasSelection({
    dispatch,
    mode: () => mode,
    plans,
    routed: {
      compact: false,
      path: "components/action",
      preview: "light",
      savedVariant: false,
      scheme: "light",
    },
    set: true,
    state,
  });
  seen.selection = selection;
  // The canvas's Escape steps the selection up, as the canvas stage asks.
  useCanvasActiveFrame(false, "components/action", selection.escape);
  return null;
}

/** The top bar's search keys, for a bar that the test gives. */
export function SearchKeys({ bar }: { bar: RefObject<TopBarHandle | null> }) {
  useShellKeyAction("search", () => {
    const handle = bar.current;
    if (!handle) return false;
    handle.focusSearch();
    return true;
  });
  return null;
}

/**
 * Render the Action's first frame with its canvas selection in a mode, and
 * the Escape that the frame's document forwards.
 */
export function selectionInShell(t: TestContext) {
  registerDom(t);
  const plans = canvasPlans("components/action").slice(0, 1);
  const [plan] = plans;
  assert.ok(plan);
  const { adapter, mounts } = fakeAdapter();
  const seen: Seen = {};
  const node = (mode: CanvasMode) => (
    <Root plan={plan}>
      <Selection mode={mode} plans={plans} seen={seen} />
    </Root>
  );
  const view = renderInShell(adapter, plan.entry.path, node("inspect"));
  const escape = () =>
    act(() => mounts[0]!.onEvent!({ type: "canvas-key", key: "escape" }));
  return { escape, node, plan, seen, view };
}
