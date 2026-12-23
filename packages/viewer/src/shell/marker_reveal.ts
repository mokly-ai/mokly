/**
 * The host's way to show the part of one of its markers. The page of the part's
 * frame scrolls to the part when the frame shows another place, and the stage
 * then moves to the middle of the part. The boxes of a frame name places in the
 * frame, so neither the stage's clip nor its position changes them.
 */

import type { Box } from "@mokly/frame";

import type { FrameRef } from "../host/presence.js";

import type { Point } from "./canvas_stage_geometry.js";
import { scrollToFrameElement } from "./frame_element_inspection.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { MarkerTarget } from "./host_targets.js";

/** A marker's part, in the frame that shows its scope. */
export interface MarkerPart {
  boxes: readonly Box[] | undefined;
  /** Whether a newer measurement of the frame runs. */
  pending: boolean;
  session: ShellFrameSession;
  target: Exclude<MarkerTarget, { unavailable: true }>;
}

/** The middle of the union of a part's boxes, in its frame's visible area. */
export function partMiddle(boxes: readonly Box[]): Point | undefined {
  const drawn = boxes.filter(({ width, height }) => width > 0 || height > 0);
  if (!drawn.length) return undefined;
  const left = Math.min(...drawn.map(({ x }) => x));
  const top = Math.min(...drawn.map(({ y }) => y));
  const right = Math.max(...drawn.map(({ x, width }) => x + width));
  const bottom = Math.max(...drawn.map(({ y, height }) => y + height));
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

function within(value: number, length: number): number {
  return Math.min(length, Math.max(0, value));
}

function targetFrame({ target }: MarkerPart): FrameRef {
  const { screenPath, stepIndex, viewport, colorScheme } =
    "element" in target ? target.element : target.instance;
  return {
    screenPath,
    ...(stepIndex === undefined ? {} : { stepIndex }),
    viewport,
    colorScheme,
  };
}

/** Show the part of the last marker that the host asked for. */
export class MarkerReveal {
  private wanted:
    { id: string; scroll: "none" | "running" | "done" } | undefined;

  constructor(
    private readonly registry: ShellFrameRegistry,
    private readonly part: (id: string) => MarkerPart | undefined,
    private readonly move: (frame: FrameRef, point: Point) => void,
  ) {}

  show(id: string): void {
    this.wanted = { id, scroll: "none" };
    this.changed();
  }

  /** Continue once the frame measured its part, as each new measurement asks. */
  changed(): void {
    const { wanted } = this;
    if (!wanted || wanted.scroll === "running") return;
    const part = this.part(wanted.id);
    if (part?.pending) return;
    const middle = part?.boxes && partMiddle(part.boxes);
    if (!part || !middle) {
      this.wanted = undefined;
      return;
    }
    const { clientHeight, clientLeft, clientTop, clientWidth } =
      part.session.element;
    const shown = {
      x: within(middle.x, clientWidth),
      y: within(middle.y, clientHeight),
    };
    if (
      wanted.scroll === "none" &&
      (shown.x !== middle.x || shown.y !== middle.y)
    ) {
      wanted.scroll = "running";
      void this.scroll(part).then(() => {
        wanted.scroll = "done";
        if (this.wanted !== wanted) return;
        this.registry.refreshGeometry([part.session]);
        this.changed();
      });
      return;
    }
    this.wanted = undefined;
    this.move(targetFrame(part), {
      x: shown.x + clientLeft,
      y: shown.y + clientTop,
    });
  }

  /** A page that cannot scroll keeps its place, and the stage still moves. */
  private async scroll({ session, target }: MarkerPart): Promise<void> {
    try {
      if ("element" in target)
        await scrollToFrameElement(this.registry, [session], target.element);
      else
        await this.registry.inspection.scrollToInstance(target.instance, [
          session,
        ]);
    } catch {
      return;
    }
  }

  dispose(): void {
    this.wanted = undefined;
  }
}
