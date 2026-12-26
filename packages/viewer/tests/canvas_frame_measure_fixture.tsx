/**
 * One canvas frame for the unit tests of a component frame's measurement, at
 * each place that decides whether the canvas shows it.
 */

import type { Box, FrameAdapter } from "@mokly/frame";

import { CanvasFrameShownContext } from "../src/shell/canvas_frame_shown.js";
import {
  DESKTOP_FRAME_SIZE,
  type CanvasFrameSize,
} from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { CanvasComparisonContext } from "../src/shell/comparison_canvas_context.js";

import type { fakeAdapter } from "./canvas_frame_fixture.js";
import { renderInShell } from "./canvas_frame_fixture.js";

/** A leaf component's content box: a 160 × 40 button 24px from the top left. */
export const BUTTON: Box = { x: 24, y: 24, width: 160, height: 40 };

/** The size that the button's frame takes: its box with the same margins. */
export const BUTTON_FRAME: CanvasFrameSize = { width: 208, height: 88 };

/**
 * Whether the canvas shows a frame, hides its cell, or stands under a state
 * of a comparison.
 */
type Place = "covered" | "hidden" | "shown";

/** A comparison whose state covers the canvas. */
const COVERED = {
  covered: true,
  pairs: false,
  fitKey: (live: string) => live,
  frames: <Frames,>(live: Frames) => live,
};

/** One canvas frame in a live shell whose frames mount through `adapter`. */
export function mountFrame(
  adapter: FrameAdapter,
  plan: CanvasFramePlan,
  sizes: [string, CanvasFrameSize][],
  first: Place = "shown",
) {
  const frame = (next: CanvasFramePlan, place: Place) => (
    <CanvasComparisonContext value={place === "covered" ? COVERED : undefined}>
      <CanvasFrameShownContext value={place !== "hidden"}>
        <CanvasLiveFrame
          hasDarkFragments={false}
          onSize={(key, size) => sizes.push([key, size])}
          plan={next}
          size={DESKTOP_FRAME_SIZE}
        />
      </CanvasFrameShownContext>
    </CanvasComparisonContext>
  );
  const view = renderInShell(adapter, plan.entry.path, frame(plan, first));
  return {
    rerender: (next: CanvasFramePlan, place: Place = "shown") =>
      view.rerender(frame(next, place)),
    unmount: () => view.unmount(),
    /** Whether the frame shows nothing because its size is not known. */
    unsized: () => view.container.querySelector("[data-unsized]") !== null,
  };
}

/** An adapter whose first mount is that of `adapter`, and whose later mounts fail. */
export function failsAfterFirst({
  adapter,
  calls,
}: ReturnType<typeof fakeAdapter>): FrameAdapter {
  return {
    mount: (element, view) =>
      calls.mounts === 0
        ? adapter.mount(element, view)
        : Promise.reject(new Error("unavailable")),
  };
}
