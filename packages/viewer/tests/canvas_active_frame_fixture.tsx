/**
 * A canvas's active frame around live frames, outside the canvas stage, for
 * the tests of the active frame and of the dimmed frames.
 */

import assert from "node:assert/strict";

import type { ReactNode } from "react";

import {
  CanvasActiveFrameContext,
  useCanvasActiveFrame,
  type CanvasActiveFrame,
} from "../src/shell/canvas_active_frame.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import { useShellKeyDown } from "../src/shell/shell_key_bindings.js";
import { useShellStore } from "../src/shell/store_context.js";

import { canvasPlans } from "./canvas_frame_fixture.js";

/** What the last render of `ActiveCanvas` holds. */
export const activeCanvas: {
  /** The active frame's context of each render, the last one last. */
  contexts: CanvasActiveFrame[];
  /** Ends the active frame, as a click on the empty canvas does. */
  end: () => void;
  /** The frame registry of the shell, which holds Highlight components. */
  registry: ShellFrameRegistry | undefined;
} = { contexts: [], end: () => {}, registry: undefined };

/** A canvas's active frame around its frames, outside the canvas stage. */
export function ActiveCanvas({
  children,
  compact = false,
  path = "product/browse/home",
}: {
  children: ReactNode;
  compact?: boolean;
  path?: string;
}) {
  const active = useCanvasActiveFrame(compact, path);
  const root = useShellRoot()!;
  const keydown = useShellKeyDown(root.elements.root, useShellStore());
  activeCanvas.registry = useOptionalShellFrameRegistry();
  activeCanvas.end = active.end;
  activeCanvas.contexts.push(active.context);
  // The shell's root hears the Escape that a frame forwards.
  return (
    <div onKeyDown={(event) => keydown(event.nativeEvent)} ref={root.ref}>
      <CanvasActiveFrameContext value={active.context}>
        {children}
      </CanvasActiveFrameContext>
    </div>
  );
}

/** The live frames of a screen, each with its own key. */
export function frames(plans: readonly CanvasFramePlan[]) {
  return plans.map((plan) => (
    <CanvasLiveFrame
      hasDarkFragments={false}
      key={plan.key}
      plan={plan}
      size={DESKTOP_FRAME_SIZE}
    />
  ));
}

/** Whether each frame of the canvas dims, in the canvas's order. */
export function dims(container: HTMLElement): boolean[] {
  return [...container.querySelectorAll("figure")].map((figure) =>
    figure.hasAttribute("data-dimmed"),
  );
}

/** The first two frames of the fixture's screen. */
export function twoPlans(): [CanvasFramePlan, CanvasFramePlan] {
  const [first, second] = canvasPlans("product/browse/home");
  assert.ok(first && second);
  return [first, second];
}
