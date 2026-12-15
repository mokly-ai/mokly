/**
 * The hover outline of a canvas: from the newest `hover` event of a canvas
 * frame, the target that `canvas_hover_targets.ts` finds, and its box and
 * name from `canvas_hover_box.ts`. The reader finds the target again when
 * the selection, the shown tab, the layout, an inspection's claim, or the
 * frame's usage or element state changes while the pointer rests, so after a
 * click the outline moves to what the next click selects. A hover exit ends
 * the outline, and so does a `geometry` event of its frame: the page can move
 * under the resting pointer, and the frame names what lies under it again
 * only at the next hover. A Layers row under the pointer takes the place of
 * the frame's hover, and a `geometry` event of its frame measures it again,
 * because the row still names the same layer. One measurement runs at a
 * time, and a box applies only while its target is the newest and its
 * session keeps the revision that asked. The pointer's moves over one target
 * measure nothing again.
 */

import type { Box, FrameEvent } from "@mokly/frame";

import { hoverBox } from "./canvas_hover_box.js";
import {
  CanvasHoverTargets,
  sameFoundTarget,
  type CanvasHover,
  type CanvasHoverInputs,
  type FoundHoverTarget,
} from "./canvas_hover_targets.js";
import { captureFrame, currentFrameCapture } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/** What a container draws of the hover outline. */
export interface CanvasHoverOutline {
  /** The key of the canvas frame that the outline stands on. */
  frame: string;
  kind: "instance" | "element";
  /** The instance's component title, or the element's tag and first class. */
  name: string;
  /** The target's box, in the CSS pixels of the frame's document. */
  box: Box;
}

/** Read the hover outline of one canvas's frames. */
export class CanvasHoverReader {
  private readonly targets: CanvasHoverTargets;
  private inputs: CanvasHoverInputs | undefined;
  private hover: CanvasHover | undefined;
  private measured: FoundHoverTarget | undefined;
  private value: CanvasHoverOutline | undefined;
  private readonly listeners = new Set<() => void>();
  private connected = false;
  private inFlight = false;
  private pending = false;
  private request = 0;

  constructor(private readonly registry: ShellFrameRegistry) {
    this.targets = new CanvasHoverTargets(registry);
  }

  snapshot = (): CanvasHoverOutline | undefined => this.value;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  connect(): () => void {
    this.connected = true;
    const changed = () => this.update();
    const stops = [
      this.registry.subscribe(changed),
      this.registry.elements.subscribe(changed),
      this.registry.inspection.subscribe(changed),
      this.registry.subscribeEvents((session, event) =>
        this.hear(session, event),
      ),
    ];
    this.update();
    return () => {
      for (const stop of stops) stop();
      this.connected = false;
      this.hover = undefined;
      this.update();
    };
  }

  /** Read the canvas's `inputs`, and find the outline's target again. */
  update(inputs: CanvasHoverInputs | undefined = this.inputs): void {
    this.inputs = inputs;
    const { hover } = this;
    // The pointer on a Layers row stands in the panel, away from every frame.
    const next =
      this.connected && inputs?.row
        ? this.targets.findRow(inputs.row, inputs)
        : this.connected && hover && inputs
          ? this.targets.find(hover, inputs)
          : undefined;
    const measured = this.measured;
    if (
      next === measured ||
      (next && measured && sameFoundTarget(next, measured))
    )
      return;
    this.measured = next;
    this.request += 1;
    this.publish(undefined);
    this.pending = next !== undefined;
    void this.measure();
  }

  private hear(session: ShellFrameSession, event: FrameEvent): void {
    const own = session === this.hover?.session;
    if (event.type === "hover") {
      // Each frame sends its own events, so the exit of the frame that the
      // pointer left can come after the first hover of the next frame.
      const exit = event.key === null && event.element === undefined;
      if (exit && this.hover && !own) return;
      this.hover = { ...event, session, revision: session.usageRevision };
      this.update();
    } else if (event.type === "geometry") {
      const row =
        this.inputs?.row !== undefined &&
        this.measured?.hover.session === session;
      if (!own && !row) return;
      // The page can move under the resting pointer.
      if (own) this.hover = undefined;
      // A row stays under the pointer and names the same layer, so its
      // outline measures the moved box.
      if (row) this.measured = undefined;
      this.update();
    }
  }

  private publish(value: CanvasHoverOutline | undefined): void {
    if (this.value === value) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  }

  private async measure(): Promise<void> {
    if (this.inFlight || !this.pending) return;
    this.pending = false;
    const measured = this.measured;
    const session = measured?.hover.session;
    const mounted = session?.mounted;
    const usage = measured?.evidence.ready;
    if (!measured || !session || !mounted || !usage) return;
    const capture = captureFrame(session);
    const request = this.request;
    const apply = (box: Box | undefined, name: string) => {
      if (
        request !== this.request ||
        measured !== this.measured ||
        !currentFrameCapture(this.registry, capture)
      )
        return;
      const { frame, kind } = measured.target;
      this.publish(box && { frame, kind, name, box });
    };
    this.inFlight = true;
    try {
      const { box, name } = await hoverBox(measured.target, mounted, {
        checked: measured.evidence.checked,
        hover: measured.hover,
        revision: measured.evidence.revision,
        titles: this.inputs?.titles ?? new Map(),
        usage,
      });
      apply(box, name);
    } catch {
      apply(undefined, "");
    } finally {
      this.inFlight = false;
      if (this.pending) void this.measure();
    }
  }
}
